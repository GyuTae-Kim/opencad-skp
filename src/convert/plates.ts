/**
 * 563차: 판 부품 — 그룹·컴포넌트마다 판인지 보고, 같은 것끼리 묶어 길이·폭·두께와 윤곽을 낸다(순수 셈, DOM 없음). 구성 탭 옆 「판 부품」 탭이 부를 때만 받는 조각이다.
 *
 * - 부품: 제 면을 바로 가진 그룹·컴포넌트 하나. 안에 다른 그룹이 들었으면 그 안쪽 것이 따로 부품이다.
 *   564차: 한 그룹의 면이나 그룹에 넣지 않은 면이 떨어진 덩이(변도 꼭짓점도 함께 쓰지 않는 것) 여럿이면 덩이마다 부품이다. 맞닿아 변을 함께 쓰는 판은 나눌 근거가 없어 한 덩이로 본다.
 *   568차: 속이 막힌 빈 데의 벽(안쪽 껍데기 — shells.ts)은 떨어져 있어도 부품이 아니라 그 바깥 덩이의 일부다. 속이 빈 판(틀·허니컴 문짝)은 바깥 치수의 판 하나이고 빈 데가 있다고 적는다.
 *   밖에서 닿지 않는 빈 데는 판 한 장에서 깎아 낼 수 없으니 애초에 짜 맞춘 판이고, 재단과 주문에 쓰는 것은 바깥 치수다(밖에서 깎은 몫을 보는 「절반」 규칙은 여기에 쓰지 않는다).
 * - 판: 닫힌 한 덩이이고, 서로 나란한 넓은 두 면이 있고, 그 사이를 옆면이 막은 것. 나란한 방향이 여럿이면(상자) 가장 얇은 쪽이 두께다.
 *   옆면은 비스듬해도 된다(연귀·모깎기) — 다만 비스듬한 면이 두께의 1.2배보다 옆으로 넓으면 두께가 고르지 않은 것으로 본다. 윤곽은 가장 바깥이다.
 *   깎아 낸 몫이 절반을 넘거나(서랍 통·앵글), 폭이 두께에 가까운 막대·덩어리는 판이 아니다. 판이 아닌 것은 까닭마다 돌려준다(말없이 빼지 않는다).
 * - 각재(579차): 판이 아닌 막대 가운데 단면이 네모이고 곧은 것(다리·가로대·틀)은 길이 × 단면으로 적는다. 판의 줄 뒤에 이어지므로 판의 번호는 그대로고 겹치지 않는다. 같은 두께의 판이 있는 쫄대는 전처럼 판이다.
 *   길이가 단면의 큰 변의 1.5배가 안 되는 토막은 어느 쪽이 길이인지 말할 수 없고, 단면의 큰 변이 300 mm를 넘는 것은 대개 가전이나 벽을 통째로 그린 상자라 각재로 보지 않는다.
 *   모서리를 단면 폭의 0.45배 넘게 깎거나 둥글린 것(육각·팔각·둥근 봉), 두 긴 옆면이 길이와 나란하지 않은 것(쐐기·휜 다리), 덩치가 두른 상자의 절반이 안 되는 것도 네모난 막대가 아니다.
 *   정사각 단면은 넓은 면이라 할 것이 없다: 이웃한 두 옆면에서 저마다 읽어(turn) 가공이 더 많이 보이는 쪽을 앞면으로 삼고, 같은 부품인지는 두 읽기 모두로 본다 — 네 번 돌리고 뒤집은 여덟 자세가 한 줄로 묶인다.
 * - 홈과 막힌 구멍: 한쪽에서 보이는 바닥이 판의 겉면보다 낮은 곳. 깊이를 함께 낸다.
 * - 옆면 구멍(564차 — bores.ts): 곧은 옆면에서 안으로 난 둥근 구멍은 어느 변의 어디에 지름·깊이가 얼마인지 적고, DXF에는 위에서 본 네모로 따로 둔다(SIDE_앞면에서 가운데까지).
 * - 옆면 홈(566차 — slots.ts): 곧은 옆면에서 안으로 난 네모난 홈과 구멍도 어느 변의 어디에 길이·폭·깊이가 얼마인지 적고, DXF에는 위에서 본 네모로 둔다(SLOT_앞면에서 홈까지_W폭). 넓은 면으로도 트인 ㄴ자 턱은 그 면의 홈이다.
 *   그 밖의 것(기울어진 구멍 등)은 윤곽에 넣을 수 없어 있다는 것만 적는다.
 * - 573차: 원뿔과 비스듬한 벽이 든 것(carves.ts) — 끝이 뾰족한 구멍(곧은 데까지와 뾰족한 끝까지의 깊이를 함께), 접시 자리, V홈·주먹장 홈·T홈. 넓은 면의 것은 저마다의 도면층(DRILL·SINK·VEE·DOVETAIL·TSLOT)에 입구의 모양을 둔다.
 *   평평한 바닥이 있는 것(바닥이 있는 V홈, T홈의 바닥)은 그 바닥의 홈(POCKET)도 전처럼 남는다. 드릴 끝을 막은 아주 작은 평면만은 홈의 바닥으로 보지 않는다(뾰족한 끝의 깊이가 홈의 깊이로 읽히지 않게).
 *   570차: 서로 이어진 것(단이 진 홈, 모퉁이를 돌아 이어진 홈, 홈과 만난 장부 구멍 — joins.ts)은 저마다 옆면에서 판 것으로 나눠 적는다. 나누는 법이 하나로 정해지지 않으면 있다고만 적는다.
 * - 구멍이 넓은 면의 홈과 이어진 데(567차): 그 자리에는 홈의 바닥이 없다. 「윤곽 − 겉면 − 비스듬한 면 − 남은 바닥」의 나머지가 구멍이 먹은 자리이므로 구멍과 이어진 바닥에 되돌려, 홈의 고리는 구멍이 없던 것처럼 온전하다.
 *   고리의 변은 늘 원래 모형의 변에서 온다(셈으로 만든 점은 단이 진 두 바닥의 경계를 곧게 늘인 끝뿐이다). 자리와 크기를 모르는 구멍도 같게 메우고, 있다는 것은 옆면·속 안내로 적는다.
 * - 옆면에 칠한 재질(574차 — rims.ts): 바깥을 보는 쪽의 재질이 둘레의 어느 변 어디부터 어디까지인지. 연귀처럼 비스듬한 옆면의 재질도 옆면 재질로 세되, 칠하지 않았거나 넓은 면과 같은 재질이면 전처럼 갈라 보지 않는다.
 * - 비스듬한 면(567차): 넓은 면에 나란한 변이 바깥 윤곽에 놓인 것(과 거기서 이어진 것)만 비스듬한 옆면이고, 그 밖의 것은 넓은 면에서 깎은 데(V홈·접시 자리)로 갈라 적는다.
 * - 같은 부품: 돌리고 뒤집어 포갰을 때 윤곽·구멍·홈(깊이와 어느 면인지)·옆면·재질이 모두 맞는 것. 거울로만 맞는 것은 다르다(어느 줄과 거울인지 적는다).
 *   관통 구멍뿐이고 앞뒤 재질이 같은 판은 뒤집으면 거울 모양이 되므로 거울로 놓아도 같은 부품이다. 막힌 구멍이나 앞뒤 재질이 다르면 갈린다.
 * - 585차: 끝이 둥글거나 서로 만난 V홈(vees.ts)은 줄마다 하나의 홈이고, 판을 가로질러 살을 얇게 남긴 것은 접는 선(FOLD)으로도 둔다.
 * - 셈의 양: 판정은 부품의 삼각형 수에 비례하고, 같은 것 찾기는 돌려도 그대로인 일곱 값(길이·폭·두께·부피/넓이·도는 반지름, 구멍과 홈이 가운데에서 떨어진 거리의 평균과 최댓값)의 칸으로 찾아
 *   그 칸의 것하고만 견준다(크기와 구멍 수가 같고 구멍 자리만 다른 판이 많아도 한 칸에 몰리지 않는다).
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import { readFaceIndex, triangleCount } from '../app/faces';
import type { MeshScope, PlateBit, PlateBore, PlateCarve, PlateList, PlateLoop, PlateRow, PlateShape, PlateSlot, PlateWhy } from '../app/protocol';
import { nodeName, nodeTag, readTree, type TreeView } from '../app/tree';
import { mmPerSceneUnit } from '../app/units';
import type { SkpMaterialStat } from '../scene';
import { type Bore, boresOf, eachEdge, partAt, sheetsOf } from './bores';
import { angleOf, type CarveAsk, type Cone, conesOf, cornersAt, type Shape, type Trench, trenchesOf } from './carves';
import { carveLayer, depthName, type DxfLoop, type DxfText, foldLayer, type P2, slotLayer } from './dxf';
import { areaOf, cached, dot, edgeKey, Faces, fileUnit, type Fit, fitCurve, type Frame, frameOf, gap, guessRounds, linesOf, type Lines, type Net, netOf, off, type Part, push, reachOf, type Ring, rings, rotate, roundOf, segsOf, type Tols, traced, trisOf, Weld, without } from './outline';
import { BAR_LABEL, LOOSE, layPlates, plateNames } from './platelay';
import { added, linked, met, unread } from './meets';
import { pieces, runTree, stepOf, type V3 } from './remesh';
import { boxOf, convex, type Flap, joined, meets, uncovered } from './seen';
import { Repeats } from './repeats';
import { ends, type HoleRims, type Rim, rimRows, rimsOf, type Strip } from './rims';
import { cavities } from './shells';
import { cornerOf, shapeOf, type Slot, slotsOf } from './slots';
import { veeLong, veeRim, veeSpots } from './vees';

/** 한 높이로 볼 거리(mm): 좌표를 인치 소수 셋째 자리로 반올림하고 배율을 준 것까지 */
const LEVEL_MM = 0.1;
/** 같은 부품으로 볼 치수·자리의 차이(mm) */
const SAME_MM = 0.1;
/** 막대·덩어리: 폭이 두께의 이 배가 안 되는 것. 두꺼운 것(100 mm 넘음)은 더 넓어야 판이다 */
const WIDE = 1.5;
const THICK_MM = 100;
const THICK_WIDE = 5;
/** 579차: 각재의 단면으로 볼 가장 큰 변(mm)과, 모서리를 깎거나 둥글린 폭이 단면의 폭에서 차지할 수 있는 몫(정육각은 0.5다) */
const BAR_MM = 300;
const SHORN = 0.45;
/** 579차: 길이와 나란한 옆면으로 볼 기울기(한쪽이 가늘어지는 다리까지) */
const TAPER = 0.1;
/** 571차: 붙는 자리의 가장 좁은 폭(mm) — 이보다 좁으면 모서리만 스친 것이다 */
export const PAD_MM = 1;
/** 비스듬한 옆면이 옆으로 나갈 수 있는 거리(두께의 배) */
const SLOPE = 1.2;
/** 덮은 면과 덮인 면을 하나씩 견줄 짝의 수 */
const PAIRS = 1e5;

/** 견줄 자리 하나: 가운데에서의 자리와 아래 겉면에서의 높이. up: 어느 겉면 쪽을 보나(0 = 상관없음). weak: 거의 곧은 자리의 점이라 짝이 없어도 된다 */
export interface Mark {
  p: P2;
  z: number;
  kind: string;
  size: number;
  up: -1 | 0 | 1;
  weak: boolean;
}
export interface Plate {
  node: number;
  /** 노드의 일부이면(564차) 그 면들 */
  own?: readonly number[];
  size: V3;
  /** 부피 / 넓이 · 도는 반지름 */
  deep: number;
  spin: number;
  /** 구멍·홈의 가운데가 판의 가운데에서 떨어진 거리: 평균과 가장 먼 것(없으면 0) */
  far: [number, number];
  rings: Ring[];
  marks: Mark[];
  /** 겉면(보는 쪽, 반대쪽)과 옆면의 재질 번호 */
  mats: [string, string, string];
  /** 574차: 바깥 윤곽의 토막마다 옆면에 칠한 재질과, 둥글지 않은 관통 구멍의 둘레에 칠한 재질마다의 길이 */
  rims: Rim[];
  inner: [mat: number, len: number][];
  /** 575차: inner의 구간들 */
  holed?: HoleRims[];
  holes: number;
  depths: number[];
  rough: number;
  guessed: number;
  /** 자리와 지름·깊이를 아는 옆면 구멍(564차) */
  bores: Bore[];
  /** 자리와 길이·폭·깊이를 아는 옆면의 네모난 홈·구멍(566차) */
  slots: Slot[];
  /** 넓은 면의 원뿔(끝이 뾰족한 구멍과 접시 자리)과, V홈·주먹장 홈·T홈(573차) */
  cones: Cone[];
  trenches: Trench[];
  /** 그 밖에 옆면에 난 구멍·홈(hidden: 바깥 옆면에 닿지 않고 속에만 있다), 비스듬한 옆면 */
  side: boolean;
  hidden: boolean;
  slope: boolean;
  /** 넓은 면에 비스듬히 깎인 데(567차) */
  tilt: boolean;
  /** 속이 막힌 빈 데(568차) */
  cavity: boolean;
  /** 571차(mates.ts): 모형에 놓인 자세, rings 끝의 홈·막힌 구멍마다 바닥의 높이와 보는 쪽, 읽지 못한 구멍·홈의 점, 붙을 수 있는 평평한 면, 한 점으로 본 거리 */
  pose: Pose;
  cuts: { z: number; up: 1 | -1; /** 573차: 끝이 뾰족한 구멍이면 cones의 몇째인지(z는 곧은 데의 끝) */ cone?: number; /** 573차: trenches의 바닥이라 따로 세지 않는 것 */ own?: true; /** 586차: 크기를 읽지 못한 비스듬한 벽이 선 바닥이라, 바닥의 크기가 판 것의 크기가 아닌 것 */ skew?: true; /** 579차: 이웃한 면의 구멍과 속에서 만난 것(meets.ts) */ joined?: true }[];
  dark: V3[];
  pads: Pad[];
  tol: number;
  /** 579차: 두른 상자에서 살이 차지하는 몫과, 길이를 따라 비스듬히 깎은 옆면이 겉면의 폭에서 차지하는 몫 */
  fill: number;
  shorn: number;
  /** 579차: 두께 쪽으로 기울여 자른 두 끝이 직각에서 벗어난 각(라디안, 왼쪽·오른쪽. 곧으면 0, 앞면이 짧으면 +). 둘 다 곧으면 없다 */
  lean?: [number, number];
  /** 579차: 그렇게 자른 끝 말고도 비스듬한 옆면이 있다(모깎기·둥글림) */
  nicked: boolean;
  /** 579차: 각재. turn: 정사각 단면이면 이웃한 옆면을 앞면으로 삼아 읽은 것 */
  bar?: true;
  turn?: Plate;
  /** 579차: 이웃한 면의 구멍과 속에서 만난, 앞뒤로 뚫린 구멍의 고리(meets.ts) */
  crossed?: ReadonlySet<Ring>;
}
/** 571차: 판의 좌표(윤곽의 가로·세로, 아래 겉면에서의 높이)와 장면 좌표를 오가는 자세. 점 o가 (at)에 놓인다 */
export interface Pose {
  u: V3;
  v: V3;
  n: V3;
  o: V3;
  at: V3;
}
/** 571차: 붙을 수 있는 평평한 면 하나(선으로 나눠 그린 것은 한 면). n: 바깥을 보는 쪽, c: 가운데, edges: 둘레의 변(두 끝의 장면 좌표 여섯 수씩) */
export interface Pad {
  n: V3;
  c: V3;
  edges: Float64Array;
}
/** 568차: 속이 막힌 빈 데의 벽 하나 */
interface Cavity {
  list: readonly number[];
  sign: ReadonlyMap<number, number>;
}

type Edge2 = [a: P2, b: P2, loop: number];
/** 고리들의 변을 세로 칸에 나눠 담는다: 높이 lo~hi에 걸친 칸의 변들(점 하나는 제 칸의 변만 본다) */
function bandsOf(loops: readonly (readonly P2[])[]): (lo: number, hi?: number) => Edge2[][] {
  const edges: Edge2[] = loops.flatMap((l, i) => l.map((a, k): Edge2 => [a, l[(k + 1) % l.length]!, i]));
  let lo = Infinity, hi = -Infinity;
  for (const [a] of edges) [lo, hi] = [Math.min(lo, a[1]), Math.max(hi, a[1])];
  const n = Math.max(1, Math.min(4096, edges.length));
  const step = (hi - lo) / n || 1;
  const bin = (y: number): number => Math.max(0, Math.min(n - 1, Math.floor((y - lo) / step)));
  const bins = Array.from({ length: n }, (): Edge2[] => []);
  for (const e of edges) for (let i = bin(Math.min(e[0][1], e[1][1])); i <= bin(Math.max(e[0][1], e[1][1])); i++) bins[i]!.push(e);
  return (from, to = from) => bins.slice(bin(from), bin(to) + 1);
}
/** 점에서 오른쪽으로 그은 줄이 변을 지나나 */
const passes = ([a, b]: Edge2, p: P2): boolean => a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]);
/** 고리들로 두른 자리에 점이 드나 */
export function insideOf(loops: readonly (readonly P2[])[]): (p: P2, slack?: number) => boolean {
  const near = bandsOf(loops);
  return (p, slack = 0) => {
    let on = false;
    for (const e of near(p[1])[0]!) if (passes(e, p)) on = !on;
    if (on || !slack) return on;
    for (const l of near(p[1] - slack, p[1] + slack))
      for (const [a, b] of l) {
        const l = gap(a, b);
        const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l))) : 0;
        if (Math.hypot(a[0] + t * (b[0] - a[0]) - p[0], a[1] + t * (b[1] - a[1]) - p[1]) <= slack) return true;
      }
    return false;
  };
}
/** 점이 든 고리의 번호(없으면 -1). 고리 안의 고리면 안쪽 것 */
export function holderOf(loops: readonly (readonly P2[])[]): (p: P2) => number {
  const near = bandsOf(loops);
  const size = loops.map((l) => Math.abs(areaOf(l)));
  return (p) => {
    const on = new Set<number>();
    for (const e of near(p[1])[0]!) if (passes(e, p) && !on.delete(e[2])) on.add(e[2]);
    let best = -1;
    for (const k of on) if (best < 0 || size[k]! < size[best]!) best = k;
    return best;
  };
}

/** 꼭짓점을 하나라도 함께 쓰는 면끼리 모은 덩이들(면 차례)과, 그 덩이의 원·호만 가진 그물 */
function lumps(net: Net, list: readonly number[]): { list: readonly number[]; net: Net }[] {
  const up = list.map((_, i) => i);
  const find = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]!]!;
    return i;
  };
  const at = new Map<number, number>();
  list.forEach((f, i) => {
    for (const v of net.rim.get(f)!) {
      const j = at.get(v);
      if (j === undefined) at.set(v, i);
      else {
        const [a, b] = [find(i), find(j)];
        if (a !== b) up[Math.max(a, b)] = Math.min(a, b);
      }
    }
  });
  const by = new Map<number, number[]>();
  list.forEach((f, i) => push(by, find(i), f));
  if (by.size < 2) return [{ list, net }];
  const curves = new Map<number, number[][]>();
  for (const segs of net.curves) {
    const i = at.get(segs[0]!);
    if (i === undefined) continue;
    const l = curves.get(find(i));
    if (l) l.push(segs);
    else curves.set(find(i), [segs]);
  }
  return [...by].map(([k, l]) => {
    const mine = curves.get(k) ?? [];
    const curve = new Map<number, number>();
    mine.forEach((segs, c) => {
      for (let i = 0; i < segs.length; i += 2) curve.set(edgeKey(segs[i]!, segs[i + 1]!), c);
    });
    return { list: l, net: { ...net, curve, curves: mine } };
  });
}

/** 그 면들끼리만 이어진 그물 */
function among(net: Net, rest: readonly number[]): Net {
  const at: Net['at'] = new Map();
  for (const f of rest) {
    const rim = net.rim.get(f)!;
    for (let k = 0; k < rim.length; k += 2) push(at, edgeKey(rim[k]!, rim[k + 1]!), f);
  }
  return { ...net, at };
}

/** 면마다 바깥을 보는 쪽(+1·−1)을 이웃과 맞춘다. 닫히지 않았으면 그 까닭 */
function outward(faces: Faces, net: Net, list: readonly number[], tol: number): Map<number, number> | PlateWhy {
  const sign = new Map<number, number>();
  const heading = new Map<number, Map<number, number>>();
  let around = 0;
  for (const f of list) {
    const rim = net.rim.get(f)!;
    const m = new Map<number, number>();
    for (let k = 0; k < rim.length; k += 2) {
      m.set(edgeKey(rim[k]!, rim[k + 1]!), rim[k]! < rim[k + 1]! ? 1 : -1);
      const [p, q] = [net.weld.p[rim[k]!]!, net.weld.p[rim[k + 1]!]!];
      around += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    }
    heading.set(f, m);
  }
  sign.set(list[0]!, 1);
  for (const f of sign.keys())
    for (const [k, way] of heading.get(f)!) {
      const at = net.at.get(k)!;
      if (at.length !== 2) continue;
      const g = at[0] === f ? at[1]! : at[0]!;
      if (!sign.has(g)) sign.set(g, heading.get(g)!.get(k) === way ? -sign.get(f)! : sign.get(f)!);
    }
  // 변으로 이어지지 않은 면이 남았다(꼭짓점만 닿았거나 변 하나에 면이 셋 이상)
  if (sign.size < list.length) return 'open';
  // 닫힌 입체면 넓이 벡터의 합이 0이고, 세 축으로 센 부피가 서로 같다
  const o = faces.c[list[0]!]!;
  const sum: V3 = [0, 0, 0], vol: V3 = [0, 0, 0];
  let area = 0;
  for (const f of list) {
    const a = sign.get(f)! * faces.area[f]!;
    area += faces.area[f]!;
    for (let k = 0; k < 3; k++) {
      sum[k]! += a * faces.n[f]![k]!;
      vol[k]! += a * faces.n[f]![k]! * (faces.c[f]![k]! - o[k]!);
    }
  }
  const slip = tol * around + 1e-6 * area;
  if (sum.some((v) => Math.abs(v) > slip)) return 'open';
  const v = (vol[0] + vol[1] + vol[2]) / 3;
  if (vol.some((x) => Math.abs(x - v) > 8 * tol * area)) return 'open';
  if (v < 0) for (const [f, s] of sign) sign.set(f, -s);
  return sign;
}

/** 재질 이름(그물마다 앞·뒤) */
function materialsOf(scene: Scene3d): { of: (item: number, back: boolean) => number; /** 574차: 그쪽에서 보이는 재질(뒷면을 따로 칠하지 않은 그물의 뒷면은 앞면과 같다) */ seen: (item: number, back: boolean) => number; names: string[] } {
  const names = [''];
  const id = new Map<string, number>([['', 0], ['기본 재질', 0]]);
  const no = (s: string): number => {
    let i = id.get(s);
    if (i === undefined) id.set(s, (i = names.push(s) - 1));
    return i;
  };
  const front = new Map<string, number>(), back = new Map<string, number>();
  for (const s of (scene.meta?.materialStats ?? []) as SkpMaterialStat[]) {
    const behind = new Set(s.backMeshIds);
    for (const m of s.meshIds) (behind.has(m) ? back : front).set(m, no(s.name));
  }
  const [fronts, backs] = [front, back].map((l) => scene.meshes.map((m) => l.get(m.id) ?? 0)) as [number[], number[]];
  const of = (item: number, b: boolean): number => (b ? backs : fronts)[item]!;
  return { names, of, seen: (item, b) => of(item, b) || (b && !scene.meshes[item]!.backColor ? of(item, false) : 0) };
}

/** 그 높이의 면들 → 고리(점은 평면에서 다시 하나로 본다) */
type Flat = { weld: Weld; q: (i: number) => P2; loops: number[][] };
/** 567차: 일부만 보이는 면의 보이는 조각들과, 자르기 전부터 있던 점들 */
interface Shown {
  bits: Map<number, P2[][]>;
  real: P2[];
}
/** 한쪽 겉면: 그 높이의 면, 거기서 보이는 낮은 바닥과 비스듬한 면, 곧은 옆면으로 보지만 눌러 보면 폭이 있는 면(lean), 보이는 넓이 */
interface Skin extends Shown {
  face: number[];
  floor: number[];
  bevel: number[];
  lean: number[];
  area: number;
  /** 가려진 면으로 본 것의 가장자리가 아주 좁게 드러난 조각 */
  chips: P2[][];
}

/** 노드의 덩이 하나를 읽은 것. own: 노드의 일부이면 그 면들 */
interface Made {
  own?: readonly number[];
  made: Plate | PlateWhy;
}

class Board {
  readonly mm: number;
  /** 지금 보는 노드의 허용치 */
  private tols: Tols = { tol: 0, flatTol: 0, roundTol: 0 };
  /** 587차: 같은 모양을 옮겨만 놓은 노드는 먼저 읽은 것을 옮겨 쓴다 */
  private readonly repeats: Repeats;
  private readonly read = new Map<number, readonly Made[]>();
  constructor(
    readonly faces: Faces,
    readonly lines: Lines,
    readonly noise: ReadonlyMap<number, number>,
    readonly paint: ReturnType<typeof materialsOf>,
    readonly guess: boolean,
  ) {
    this.mm = mmPerSceneUnit(faces.scene.units);
    const sides = (item: number): string => [false, true].map((b) => `${paint.of(item, b)},${paint.seen(item, b)}`).join();
    const painted = faces.scene.meshes.map((_, item) => sides(item));
    this.repeats = new Repeats(faces, lines, this.mm, (a, b) => painted[a] === painted[b]);
  }

  /** 노드 하나(그룹에 넣지 않은 면은 -1)의 덩이마다 판인가. own: 노드의 일부이면 그 면들 */
  of(node: number): readonly Made[] {
    const { faces, mm } = this;
    const n = this.noise.get(node)!;
    this.tols = { tol: Math.max(0.01 / mm, n), flatTol: Math.max(0.05 / mm, n), roundTol: Math.max(0.03 / mm, n) };
    // 허용치가 다르면(아주 멀리 놓인 것) 저마다 읽는다
    const like = this.repeats.find(node, n <= 0.01 / mm ? 0 : n);
    let got = like && this.read.get(like.node)!;
    if (like && got) {
      const now = faces.byNode.get(node)!;
      const at = got.some((x) => x.own) ? new Map(faces.byNode.get(like.node)!.map((f, i) => [f, now[i]!])) : null;
      got = got.map(({ own: l, made }): Made => {
        const own = l?.map((f) => at!.get(f)!);
        return { ...(own ? { own } : {}), made: typeof made === 'string' ? made : this.repeats.shift(made, node, like.by, own) };
      });
    } else this.read.set(node, (got = [...this.lumpsOf(node)]));
    return got;
  }

  private *lumpsOf(node: number): Generator<Made> {
    const { faces, lines } = this;
    const whole = netOf(faces, lines, node, this.tols.tol);
    const all = lumps(whole, faces.byNode.get(node)!).map((x) => {
      const sign = outward(faces, x.net, x.list, this.tols.tol);
      return typeof sign === 'string' ? { ...x, sign: null, why: sign } : { ...x, sign, why: null };
    });
    const hollow = all.length > 1 ? cavities(faces, whole, all, (f) => this.seen(f), this.tols.tol) : [-1];
    /** 빈 데가 난 덩이 → 그 빈 데들 */
    const voids = new Map<number, Cavity[]>();
    hollow.forEach((i, k) => {
      if (i < 0) return;
      const x = { list: all[k]!.list, sign: all[k]!.sign! };
      const l = voids.get(i);
      if (l) l.push(x);
      else voids.set(i, [x]);
    });
    const one = node >= 0 && hollow.filter((i) => i < 0).length < 2;
    for (const [k, { list, net, sign, why }] of all.entries()) {
      if (hollow[k]! >= 0) {
        yield { own: list, made: 'void' };
        continue;
      }
      const made = sign ? this.lump(node, net, list, sign, voids.get(k) ?? []) : why!;
      if (one) yield { made };
      else yield { own: list, made: typeof made === 'string' ? made : { ...made, own: list } };
    }
  }

  /** 568차: 면의 보이는 쪽(앞 1, 뒤 -1): 뒤에만 재질을 칠했으면 뒤 */
  private seen(f: number): 1 | -1 {
    const { faces: { item }, paint } = this;
    return paint.of(item[f]!, true) && !paint.of(item[f]!, false) ? -1 : 1;
  }

  private lump(node: number, net: Net, list: readonly number[], sign: ReadonlyMap<number, number>, voids: readonly Cavity[]): Plate | PlateWhy {
    const { faces } = this;
    // 584차: 셈의 끝자리만 다른 넓이와 두께는 비긴 것으로 보고 앞의 것을 둔다(정사각 각재를 놓인 자리마다 다른 면에서 읽지 않게)
    const tie = 1 + 1e-6;
    const size = [...list].sort((a, b) => (faces.area[b]! > faces.area[a]! * tie ? 1 : faces.area[a]! > faces.area[b]! * tie ? -1 : 0));
    const ways: V3[] = [];
    let why: PlateWhy | null = null;
    const read: Plate[] = [];
    for (const f of size) {
      const n = faces.n[f]!;
      if (ways.some((w) => Math.abs(dot(w, n)) > 0.9999)) continue;
      // 넓은 면은 큰 면 셋 안에 있다(홈으로 잘게 나뉜 겉면도)
      if (ways.push(n) > 3) break;
    }
    const seen = ways.slice(0, 3);
    let apart: ReturnType<Board['apart']> | undefined;
    const once: (Plate | PlateWhy | undefined)[] = [];
    /** k째 방향이 두께인 판으로 읽은 것 */
    const readAlong = (k: number): Plate | PlateWhy => {
      const n = seen[k]!;
      let r = this.along(node, net, list, sign, n, voids);
      // 579차: 서로 자르지 않고 겹친 구멍이 있으면 갈라서 읽고 다시 모은다. 그래도 읽지 못한 것이 있으면 그대로 읽은 것을 둔다(그것이 더 읽었을 수 있다)
      if (typeof r === 'string' || r.side) {
        const alone = this.alone(node, net, sign, n, voids, (apart ??= this.apart(net, list, seen))(k));
        if (alone && (typeof r === 'string' || !alone.side)) r = alone;
      }
      return r;
    };
    const same = SAME_MM / this.mm;
    // 587차: 두께는 읽지 않아도 안다. 가장 얇은 쪽으로 읽힌 판의 폭이 두께보다 넉넉히 넓으면 다른 두 쪽으로 읽은 것은 쓰이지 않으므로 읽지 않는다
    // (구멍이 많은 판은 옆에서 볼 때 구멍의 벽이 모두 비스듬한 면이라 그 둘이 가장 오래 걸렸다)
    const thick = this.reaches(net, list, seen).map(([a, b]) => b - a);
    const thin = thick.reduce((m, t, k) => (t < thick[m]! ? k : m), 0);
    if (thick.every((t, k) => k === thin || t > thick[thin]! * (1 + 1e-5))) {
      const r = (once[thin] = readAlong(thin));
      if (typeof r !== 'string' && r.size[1] >= WIDE * r.size[2] && r.size[1] - r.size[2] > same) return { ...r, pads: this.pads(net, list, sign) };
    }
    for (const k of seen.keys()) {
      const r = once[k] ?? readAlong(k);
      if (typeof r === 'string') why ??= r;
      else read.push(r);
    }
    const best = read.reduce<Plate | null>((m, r) => (!m || r.size[2] * tie < m.size[2] ? r : m), null);
    // 가장 넓은 면 쪽으로는 판이 아니고 옆에서 봐야만 고른 것(쐐기·앵글): 넓은 쪽에서 본 까닭을 말한다. 579차: 각재면 좁은 면에서 읽은 것도 쓴다(끝을 가파르게 자른 가새)
    if (!best || (why && best.size[2] > best.size[1] && !barLike(best, this.mm))) return why ?? 'open';
    const pads = this.pads(net, list, sign);
    const alike = (a: number, b: number): boolean => Math.abs(a - b) <= same;
    const [L, W, T] = best.size;
    const aside = L >= WIDE * W ? read.find((r) => r !== best && alike(r.size[0], L) && alike(r.size[1], T) && alike(r.size[2], W)) : undefined;
    if (!aside) return { ...best, pads };
    const stick = W < WIDE * T && barLike(best, this.mm);
    /** 579차: 이웃한 면의 구멍과 속에서 만난 것을 두 읽기로 푼다 */
    const solved = (p: Plate, q: Plate): Plate => (stick && met(p, q, this.mm)) || p;
    return { ...solved(best, aside), pads, ...(alike(W, T) ? { turn: { ...solved(aside, best), pads } } : {}) };
  }

  /** 면들이 방향마다 놓인 높이의 처음과 끝 */
  private reaches(net: Net, l: Iterable<number>, ways: readonly V3[]): P2[] {
    const out = ways.map((): P2 => [Infinity, -Infinity]);
    for (const f of l) {
      const rim = net.rim.get(f)!;
      for (let k = 0; k < ways.length; k++) {
        const [n, x] = [ways[k]!, out[k]!];
        for (let i = 0; i < rim.length; i++) {
          const h = dot(n, net.weld.p[rim[i]!]!);
          if (h < x[0]) x[0] = h;
          if (h > x[1]) x[1] = h;
        }
      }
    }
    return out;
  }

  /**
   * 579차: 면을 서로 자르지 않은 채 겹쳐 둔 구멍과 홈(두 면에서 밀어 넣기만 한 장붓구멍)을 가른다. 한 방향에서 보면 다른 쪽 구멍의 벽이 바닥을 가려, 겉면의 넓이가 맞지 않거나 막힌 구멍이 뚫린 것으로 보인다.
   * 바깥 면을 떼면 구멍마다 따로 이어진 면들이 된다. 돌려주는 것은 ways의 k째 방향으로 볼 때 옆 구멍(그쪽 겉면에 닿지 않으면서, 닿는 구멍과 겹친 것 — gone), 그것을 뺀 나머지(rest),
   * 그것과 바깥 면만(only). 겹친 것이 없으면 null
   */
  private apart(net: Net, list: readonly number[], ways: readonly V3[]): (k: number) => { gone: number[]; rest: number[]; only: number[] } | null {
    const { faces } = this;
    const near = SAME_MM / this.mm;
    const reach = (l: Iterable<number>): P2[] => this.reaches(net, l, ways);
    const all = reach(list);
    const left = new Set(list.filter((f) => !ways.some((n, k) => Math.abs(dot(n, faces.n[f]!)) > 0.9999 && all[k]!.some((h) => Math.abs(dot(n, faces.c[f]!) - h) <= near))));
    const packs: { own: Set<number>; box: P2[]; with: number[] }[] = [];
    for (const f of left) {
      const own = new Set([f]);
      left.delete(f);
      for (const g of own) eachEdge(net, g, (_i, _j, _key, h) => void (left.delete(h) && own.add(h)));
      packs.push({ own, box: reach(own), with: [] });
    }
    // 구멍들이 가장 덜 겹쳐 늘어선 쪽으로 훑으며 아직 끝나지 않은 것하고만 견준다
    const crowd = all.map(([a, b], k) => packs.reduce((s, { box }) => s + box[k]![1] - box[k]![0], 0) / (b - a));
    const axis = crowd.reduce((m, v, k) => (v < crowd[m]! ? k : m), 0);
    packs.sort((p, q) => p.box[axis]![0] - q.box[axis]![0]);
    let live: number[] = [];
    packs.forEach((p, k) => {
      live = live.filter((j) => packs[j]!.box[axis]![1] > p.box[axis]![0] + near);
      for (const j of live) if (p.box.every(([a, b], i) => Math.min(b, packs[j]!.box[i]![1]) - Math.max(a, packs[j]!.box[i]![0]) > near)) {
        p.with.push(j);
        packs[j]!.with.push(k);
      }
      live.push(k);
    });
    return (k) => {
      const open = packs.map(({ box }) => box[k]![0] <= all[k]![0] + near || box[k]![1] >= all[k]![1] - near);
      const side = packs.map((p, i) => !open[i] && p.with.some((j) => open[j]));
      if (!side.includes(true)) return null;
      const gone = new Set(packs.flatMap((p, i) => (side[i] ? [...p.own] : [])));
      const away = new Set(packs.flatMap((p, i) => (!side[i] && (!open[i] || p.with.some((j) => side[j])) ? [...p.own] : [])));
      return { gone: [...gone], rest: list.filter((f) => !gone.has(f)), only: list.filter((f) => !away.has(f)) };
    };
  }

  /** 579차: 그렇게 가른 것을 따로 읽어 모은 것. 겉면 쪽의 구멍을 읽지 못하면 null이고, 옆 구멍을 읽지 못하면 있다고만 적는다 */
  private alone(node: number, net: Net, sign: ReadonlyMap<number, number>, n: V3, voids: readonly Cavity[], cut: ReturnType<ReturnType<Board['apart']>>): Plate | null {
    if (!cut) return null;
    const { faces, mm } = this;
    const near = this.along(node, among(net, cut.rest), cut.rest, sign, n, voids);
    if (typeof near === 'string') return null;
    // 부피는 옆 구멍까지 뺀 것이어야 어느 쪽에서 읽어도 같다
    const { size: [L, W, T], pose: { n: up }, fill, deep } = near;
    const volume = [...cut.rest, ...cut.gone].reduce((s, f) => s + sign.get(f)! * faces.area[f]! * dot(faces.n[f]!, up) * dot(faces.c[f]!, up), 0);
    const p = { ...near, deep: (volume * deep) / (fill * L * W * T) };
    const q = this.look(node, among(net, cut.only), cut.only, sign, frameOf(p.pose.n, faces.c[cut.only[0]!]!), voids, true);
    const both = typeof q === 'string' ? null : added(p, q.plate, mm);
    return both ?? unread(p, cut.gone.map((f) => ({ c: faces.c[f]!, rim: net.rim.get(f)!.map((v) => net.weld.p[v]!) })));
  }

  /** 571차: 붙을 수 있는 평평한 면들. 폭이 PAD_MM보다 좁은 것(둥근 구멍의 벽 토막 등)은 뺀다 */
  private pads(net: Net, list: readonly number[], sign: ReadonlyMap<number, number>): Pad[] {
    const { faces, mm } = this;
    const sheet = sheetsOf(faces, net, sign, this.tols.flatTol);
    const done = new Set<number>();
    const out: Pad[] = [];
    for (const f of list) {
      if (done.has(f)) continue;
      const own = new Set(sheet(f));
      const edges: number[] = [];
      const c: V3 = [0, 0, 0];
      let [area, around, first] = [0, 0, f];
      for (const g of own) {
        done.add(g);
        area += faces.area[g]!;
        if (faces.area[g]! > faces.area[first]!) first = g;
        for (let k = 0; k < 3; k++) c[k]! += faces.area[g]! * faces.c[g]![k]!;
        eachEdge(net, g, (i, j, _key, h) => {
          if (own.has(h)) return;
          const [a, b] = [net.weld.p[i]!, net.weld.p[j]!];
          edges.push(a[0], a[1], a[2], b[0], b[1], b[2]);
          around += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        });
      }
      // 네모라면 넓이 ÷ 둘레의 절반은 폭보다 조금 작다
      if ((2 * area) / around < (0.9 * PAD_MM) / mm) continue;
      const s = sign.get(first)!;
      out.push({ n: faces.n[first]!.map((v) => s * v) as V3, c: c.map((v) => v / area) as V3, edges: Float64Array.from(edges) });
    }
    return out;
  }

  /** 두께가 n 방향인 판으로 본다 */
  private along(node: number, net: Net, list: readonly number[], sign: ReadonlyMap<number, number>, n: V3, voids: readonly Cavity[]): Plate | PlateWhy {
    const { faces } = this;
    const o = faces.c[list[0]!]!;
    // 보는 쪽: 눕힌 것은 위, 세운 것은 앞, 옆을 보는 것은 오른쪽(562차 윤곽 저장과 같은 차례)
    const side = [n[2], -n[1], n[0]].find((v) => Math.abs(v) > 1e-3)!;
    const first = frameOf(side < 0 ? [-n[0], -n[1], -n[2]] : n, o);
    const back = (): ReturnType<Board['look']> => this.look(node, net, list, sign, frameOf([-first.n[0], -first.n[1], -first.n[2]], o), voids);
    // 홈이 반대쪽에 더 많으면 뒤집어 본다 — 깎을 면이 위로 온다. 587차: 반대쪽에만 있으면 다 읽기 전에 뒤집는다
    let r = this.look(node, net, list, sign, first, voids, false, true);
    if (r === 'over') {
      const over = back();
      if (typeof over === 'object') return over.plate;
      r = this.look(node, net, list, sign, first, voids);
    }
    if (typeof r === 'string') return r as PlateWhy;
    if (r.up >= r.down) return r.plate;
    const over = back();
    return typeof over === 'string' ? r.plate : over.plate;
  }

  /** 위에서 내려다본 판. early(587차): 위쪽 겉면은 온전하고 아래쪽에만 홈이 있으면 거기서 그치고 'over'를 돌려준다(뒤집어 볼 것이다) */
  private look(node: number, net: Net, list: readonly number[], sign: ReadonlyMap<number, number>, frame: Frame, voids: readonly Cavity[], capped = false, early = false): { plate: Plate; up: number; down: number } | PlateWhy | 'over' {
    const { faces, mm, paint } = this;
    const { tol, roundTol } = this.tols;
    const level = Math.max(LEVEL_MM / mm, 4 * tol);
    const high = (p: V3): number => dot(frame.n, p) - dot(frame.n, frame.o);
    const z = cached3((i) => high(net.weld.p[i]!));
    const flat3 = cached((i) => frame.flat(net.weld.p[i]!));
    // 면을 가른다: 나란한 면 · 곧은 옆면 · 비스듬한 면
    const top: number[] = [], low: number[] = [], wall: number[] = [], sloped: number[] = [];
    const at = new Map<number, [number, number]>();
    let lo = Infinity, hi = -Infinity;
    for (const f of list) {
      let a = Infinity, b = -Infinity;
      for (const v of net.rim.get(f)!) {
        const h = z(v);
        if (h < a) a = h;
        if (h > b) b = h;
      }
      at.set(f, [a, b]);
      if (a < lo) lo = a;
      if (b > hi) hi = b;
      const d = sign.get(f)! * dot(faces.n[f]!, frame.n);
      if (b - a <= level && Math.abs(d) > 0.7) (d > 0 ? top : low).push(f);
      else if (Math.abs(d) * (b - a) <= level) wall.push(f);
      else sloped.push(f);
    }
    const T = hi - lo;
    if (!(T > level)) return 'open';
    /** 비스듬하거나 휜 면이 까닭일 때 */
    const bad = (): PlateWhy => (sloped.some((f) => net.rim.get(f)!.some((v, k, l) => k % 2 === 0 && net.soft.has(edgeKey(v, l[k + 1]!)))) ? 'curved' : sloped.length ? 'sloped' : 'hollow');
    const mid = (f: number): number => (at.get(f)![0] + at.get(f)![1]) / 2;
    const up = (f: number): boolean => sign.get(f)! * dot(faces.n[f]!, frame.n) > 0;
    const cast = (f: number): number => faces.area[f]! * Math.abs(dot(faces.n[f]!, frame.n));
    const flaps = (fs: readonly number[]): Flap[] =>
      fs.flatMap((f) => {
        return convex(trisOf(faces, net, f), flat3, tol).flatMap((p) => (areaOf(p) > 0 ? [{ f, p }] : []));
      });
    // 567차: 거의 곧은 면도 눌러 보면 폭이 조금 있다(둥근 구멍의 벽에서 가장 바깥 토막들). 빼놓으면 그만큼 틈이 남는다
    const lean = wall.filter((f) => 2 * cast(f) > tol * rimOf(net.rim.get(f)!, flat3));
    /** 그 면의 평면이 평면 위의 자리 p에서 놓인 높이 */
    const lie = cached3((f) => {
      const [n, c] = [faces.n[f]!, frame.flat(faces.c[f]!)];
      const g = frame.flat([frame.o[0] + n[0], frame.o[1] + n[1], frame.o[2] + n[2]]);
      const d = dot(n, frame.n);
      return { c, g: [g[0] / d, g[1] / d] as P2, z: high(faces.c[f]!) };
    });
    const highAt = (f: number, p: P2): number => {
      const { c, g, z } = lie(f);
      return z - (p[0] - c[0]) * g[0] - (p[1] - c[1]) * g[1];
    };
    /** 겉면에서 보이지 않는 면(일부만 보이는 것도): 옆면의 구멍·홈이다. veil: 그런 면 가운데 거의 곧은 것 */
    const inner: number[] = [];
    const veil = new Set<number>();
    /** 눌러 본 면을 두른 네모 */
    const spanOf = cached3((f) => boxOf(net.rim.get(f)!.map(flat3)));
    const faceOf = (over: boolean): number[] => (over ? top : low).filter((f) => (over ? hi - mid(f) : mid(f) - lo) <= level);
    // 587차: 한쪽에라도 평평한 겉면이 없으면(깎은 다리, 손잡이) 가려진 데를 찾기 전에 안다
    if (!faceOf(true).length || !faceOf(false).length) return bad();
    const skin = (over: boolean): Skin => {
      const [flats, others] = over ? [top, low] : [low, top];
      const face = faceOf(over);
      const s: Skin = { face, floor: [], bevel: [], lean: [], area: 0, bits: new Map(), real: [], chips: [] };
      const floors = flats.filter((f) => (over ? hi - mid(f) : mid(f) - lo) > level);
      const bevels = sloped.filter((f) => up(f) === over);
      const rest = [...floors, ...bevels, ...lean.filter((f) => up(f) === over)];
      // 덮을 수 있는 것: 반대쪽을 보는 면 가운데 반대쪽 겉면이 아닌 것. 없으면 모두 보인다
      const covers = rest.length ? [...others.filter((f) => (over ? mid(f) - lo : hi - mid(f)) > level), ...sloped.filter((f) => up(f) !== over)] : [];
      if (covers.length) for (const f of lean) if (up(f) !== over) covers.push(f);
      // 587차: 덮을 수 있는 것과 자리가 겹치는 면만 견준다(나머지는 모두 보인다). 짝이 아주 많으면 덮을 수 있는 것을 모두 두른 네모하고만
      const lids = covers.map(spanOf);
      const all = joined(lids);
      const near = rest.filter((f) => meets(spanOf(f), all, tol) && (lids.length * rest.length > PAIRS || lids.some((l) => meets(spanOf(f), l, tol))));
      const sight = near.length ? uncovered(flaps(near), flaps(covers), (f, p) => (over ? highAt(f, p) : -highAt(f, p)), tol) : null;
      rest.forEach((f, k) => {
        const list = k < floors.length ? s.floor : k < floors.length + bevels.length ? s.bevel : s.lean;
        const [bits, hid] = [sight?.seen.get(f) ?? [], sight?.hid.get(f) ?? []];
        const [shown, gone] = [bits, hid].map((l) => l.reduce((n, p) => n + areaOf(p), 0)) as [number, number];
        const around = rimOf(net.rim.get(f)!, flat3);
        /** 반올림한 좌표에서 가장자리가 조금 비어져 나온 것인가: 폭이 허용치 안쪽인 것. 면 자체가 그만큼 좁으면(둥근 구멍의 벽 토막) 그 폭의 절반 안쪽인 것 */
        const slim = (size: number, l: readonly P2[][]): boolean => size <= level * around && !this.broad(net, l, Math.min(level, cast(f) / around));
        // 가려진 데가 있고 보이는 데는 그런 가장자리뿐이면 가려진 면이다
        const buried = shown < gone && slim(shown, bits);
        if (!buried) list.push(f);
        else for (const p of bits) s.chips.push(p);
        if (!buried && (!gone || slim(gone, hid))) return;
        if (list === s.lean) veil.add(f);
        else inner.push(f);
        if (!buried) s.bits.set(f, bits);
      });
      if (s.bits.size) s.real = [...new Set([...s.bits.keys(), ...covers].flatMap((f) => net.rim.get(f)!))].map(flat3);
      s.area = [...face, ...s.floor, ...s.bevel, ...s.lean].reduce((n, f) => n + amount(s, f), s.chips.reduce((n, p) => n + areaOf(p), 0));
      return s;
    };
    const amount = (s: Skin, f: number): number => s.bits.get(f)?.reduce((n, p) => n + areaOf(p), 0) ?? cast(f);
    const [a, b] = [skin(true), skin(false)];
    if (early && !a.floor.length && !a.bevel.length && !b.bevel.length && b.floor.some((f) => amount(b, f) > 0)) return 'over';

    // 윤곽: 홈이 없는 겉면이면 그 면 그대로, 양쪽에 홈이 있으면 겉면과 바닥을 한 평면에 눌러 잇는다
    const plain = [a, b].find((s) => !s.floor.length && !s.bevel.length);
    const flatTol = plain ? tol : Math.max(level / 2, tol);
    const src = plain ?? a;
    const laid = this.flatten(net, [...src.face, ...src.floor, ...src.bevel, ...(plain ? [] : src.lean)], flat3, flatTol, src, plain ? [] : src.chips);
    if (!laid) return bad();
    const around0 = laid.loops.map((l) => l.map(laid.q));
    // 579차: 바닥이 다른 구멍의 벽에 가려진 막힌 구멍은 겉면에서는 뚫린 것과 같아 보인다. 뚫린 구멍으로 적지 않고, 바닥을 읽지 못한 것으로 남긴다
    const shut = this.shut(net, around0, inner.filter((f) => at.get(f)![1] - at.get(f)![0] <= level && Math.abs(dot(faces.n[f]!, frame.n)) > 0.7), flat3, level);
    // 구멍의 면을 떼고 남은 입구(capped)는 막힌 것으로 본다. 부피에도 그 자리를 넣는다(아래쪽 입구는 높이가 0이라 더할 것이 없다)
    let volume = 0;
    if (capped) {
      const rims = [a, b].map((s) => s.face.flatMap((f) => { const l: P2[] = []; eachEdge(net, f, (i, j, _key, g) => void (g < 0 && l.push(flat3(i), flat3(j)))); return l; }));
      const [over, under] = rims.map((l) => Math.abs(l.reduce((s, p, i) => (i % 2 ? s : s + (p[0] * l[i + 1]![1] - l[i + 1]![0] * p[1]) / 2), 0))) as [number, number];
      a.area += over;
      b.area += under;
      volume = over * T;
      const lids = new Set(rims.flatMap((l) => l.map((p) => laid.weld.id([...p, 0], false))));
      laid.loops.forEach((l, k) => { if (areaOf(around0[k]!) < 0 && l.every((v) => lids.has(v))) shut.add(k); });
    }
    const all = shut.size ? { ...laid, loops: laid.loops.filter((_, k) => !shut.has(k)) } : laid;
    const pts = around0.filter((_, k) => !shut.has(k));
    const areas = pts.map(areaOf);
    const area = areas.reduce((s, v) => s + v, 0);
    const around = pts.reduce((s, l) => s + roundOf(l), 0);
    const slip = (level / 2) * around + 1e-6 * area;
    if (areas.filter((v) => v > 0).length !== 1 || Math.abs(a.area - area) > slip || Math.abs(b.area - area) > slip) return bad();
    // 비스듬한 옆면: 두께의 1.2배 안에서만, 나란한 면이 충분히 남을 때만
    const valleys = [a, b].map((s) => this.grooved(net, new Set(s.bevel), s.floor, s === a ? 1 : -1, z, flat3, level)) as [Set<number>, Set<number>];
    for (const s of [a, b]) {
      const valley = this.swept(s.bevel, valleys[s === a ? 0 : 1], level);
      const tilt = s.bevel.reduce((n, f) => n + amount(s, f), 0);
      for (const f of s.bevel) {
        const d = Math.abs(dot(faces.n[f]!, frame.n));
        if (((at.get(f)![1] - at.get(f)![0]) * d) / Math.sqrt(Math.max(1e-12, 1 - d * d)) > SLOPE * T + level && !valley.has(f)) return bad();
      }
      // 585차: 옆으로 넓은 몫의 한도는 판의 끝에 댄 것이라 V홈의 벽은 세지 않는다(접는 상자처럼 깊은 V홈이 여럿인 판)
      const skewed = tilt ? s.bevel.reduce((n, f) => n + (valley.has(f) ? 0 : amount(s, f)), 0) : 0;
      if (skewed > SLOPE * T * around || s.area - skewed < area / 3 || s.face.reduce((n, f) => n + cast(f), 0) < area / 10) return bad();
    }
    // 585차: 연귀로 자른 끝의 긴 쪽으로 트인 홈은 끝의 면을 파먹어 윤곽을 그만큼 따낸 것처럼 보인다. 재단하고 홈을 판 다음 끝을 비스듬히 자르므로, 재단선도 홈도 끝의 면이 판의 겉면에 닿는 줄까지 간다
    const slid = shut.size || capped ? new Map<number, P2>() : this.slid(net, [[a, valleys[0], b, 1], [b, valleys[1], a, -1]], z, flat3, level);
    const longer = slid.size ? this.flatten(net, [...src.face, ...src.floor, ...src.bevel, ...(plain ? [] : src.lean)], (i) => slid.get(i) ?? flat3(i), flatTol, src, plain ? [] : src.chips) : null;
    const whole = longer?.loops.length === laid.loops.length ? longer : all;
    /** 도면에 놓을 자리: 그 줄까지 늘인 것 */
    const flat4 = whole === all ? flat3 : cached((i) => slid.get(i) ?? flat3(i));
    const within = insideOf(pts);
    for (const f of inner) for (const v of net.rim.get(f)!) if (!within(flat3(v), level)) return bad();
    for (const f of list) volume += sign.get(f)! * faces.area[f]! * (dot(faces.n[f]!, frame.n) * (high(faces.c[f]!) - lo));
    if (volume < (area * T) / 2) return 'hollow';

    // 고리 → 조각. 원·호 번호는 점을 눌러 이은 뒤의 변에서 다시 찾는다
    let rough = 0;
    /** 587차: 그물의 점 → 눌러 이은 고리들의 점 번호(없으면 -1). 깊이마다 모든 옆면의 점을 다시 찾지 않게 */
    const spots = new Map<Weld, (i: number) => number>();
    const spotOf = ({ weld }: Flat): ((i: number) => number) => {
      let at = spots.get(weld);
      if (!at) spots.set(weld, (at = cached3((i) => weld.id([...flat3(i), 0], false))));
      return at;
    };
    const trace = (r: Flat, layer: (size: number, loop: number[]) => string | null): Ring[] => {
      const curves: number[][] = net.curves.map(() => []);
      const curve = new Map<number, number>();
      const spot = spotOf(r);
      net.curves.forEach((l, c) => {
        let [x, y] = [Infinity, -Infinity];
        for (const v of l) [x, y] = [Math.min(x, z(v)), Math.max(y, z(v))];
        if (y - x > level) return;
        for (let k = 0; k < l.length; k += 2) {
          const [i, j] = [spot(l[k]!), spot(l[k + 1]!)];
          if (i < 0 || j < 0 || i === j) continue;
          curves[c]!.push(i, j);
          if (!curve.has(edgeKey(i, j))) curve.set(edgeKey(i, j), c);
        }
      });
      const fits = new Map<number, Fit>();
      const fit = (c: number | undefined): Fit | undefined => {
        if (c === undefined) return undefined;
        let x = fits.get(c);
        if (!x) fits.set(c, (x = fitCurve(curves[c]!, () => true, r.q, roundTol)));
        return x;
      };
      const out: Ring[] = [];
      for (const loop of r.loops) {
        const name = layer(areaOf(loop.map(r.q)), loop);
        if (name) out.push({ ...traced(loop, r.q, (i, j) => curve.get(edgeKey(i, j)), fit, { tol, roundTol }), layer: name });
      }
      for (const f of fits.values()) if (f.rough) rough++;
      return out;
    };
    const outer = trace(whole, (s) => (s > 0 ? 'OUTLINE' : 'HOLES'));
    const guess = (l: Ring[]): number => guessRounds(this.guess ? l : l.map((r) => ({ ...r })), mm, roundTol);
    let guessed = guess(outer);
    // 자리는 긴 쪽이 가로로 오게 돌려 맞춘 좌표로 — 면의 가운데도 같은 돌림을 거친다
    const first = settle(outer, outer.length);
    const place = turnOf(outer, first);
    const outline = first.find((r) => r.layer === 'OUTLINE')!.parts;
    const height = (p: V3): number => high(p) - lo;
    const sheet = sheetsOf(faces, net, sign, this.tols.flatTol);
    const onEdge = partAt(outline, level);
    // 584차: 비스듬한 바깥 옆면. 거기로 트인 홈은 그 끝에서 비스듬히 잘린 것이다. 위가 덮인 것은 옆면에서 판 V홈의 벽이다
    const slants = [a, b].flatMap((s) => s.bevel.filter((f) => !s.bits.has(f)));
    const skirt = slants.length ? this.skirting(net, new Set(slants), new Set(valleys.flatMap((l) => [...l])), z, (p) => onEdge(place(p)), flat3, level) : new Map<number, number>();
    const ask = { wall, inner, veil, sign, skirt, outline, up: frame.n, flat: (p: V3): P2 => place(frame.flat(p)), high: height, level, mm, sheet };
    const { bores, slots, used } = inner.length || veil.size ? boresOf(faces, net, ask, this.tols) : { bores: [], slots: [], used: new Set<number>() };
    // 573차: 넓은 면에서 판 T홈과 주먹장 홈(겉면에 가려진 벽에서 시작한다)
    const known = new Set<number>();
    const caps = new Set<number>();
    const trenches: Trench[] = [];
    const visited = new Set<number>();
    /** 586차: 바닥이 평평한 V 날이 판의 끝을 따라 반쪽만 지나간 바깥 옆면 */
    const flanks = new Set<number>();
    const carving: CarveAsk = {
      skin: new Map([...a.face.map((f): [number, 1 | -1] => [f, 1]), ...b.face.map((f): [number, 1 | -1] => [f, -1])]),
      wall: new Set(wall),
      level: new Map([...top.map((f): [number, 1 | -1] => [f, 1]), ...low.map((f): [number, 1 | -1] => [f, -1])]),
      up,
      flat: flat3,
      high: (i) => z(i) - lo,
      thick: T,
      outer: (i, j) => onEdge(place(half(flat3(i), flat3(j)))),
      skirt,
      taken: (f) => used.has(f),
      near: level,
      mm,
    };
    const dig = (seeds: readonly number[]): void => {
      for (const { trench, faces: l, beside = [] } of trenchesOf(faces, net, seeds, carving, visited)) {
        trenches.push({ ...trench, a: place(trench.a), b: place(trench.b) });
        for (const f of l) known.add(f);
        for (const f of beside) flanks.add(f);
      }
    };
    dig(inner.filter((f) => !used.has(f)));
    const cut = inner.some((f) => !used.has(f) && !known.has(f)) ? slotsOf(faces, net, ask, known.size ? new Set([...used, ...known]) : used, this.tols) : { slots: [], bores: [], used: [], hidden: false };
    for (const f of cut.used) used.add(f);
    for (const x of cut.slots) slots.push(x);
    for (const x of cut.bores) bores.push(x);
    // 비스듬한 면을 가른다. 둥글게 휜 면은 토막이 잘면 거의 평평한 것과 거의 곧은 것이 바닥과 옆면으로 갈려 있으므로, 완만하게 꺾여 이어진 것을 한 면으로 본다
    const tilt = (f: number): number => Math.abs(dot(faces.n[f]!, frame.n));
    /** 크기와 자리를 아는 가공의 면 */
    const read = (f: number): boolean => used.has(f) || known.has(f);
    const lost = new Set(inner.filter((f) => !read(f)));
    const floors = [...a.floor, ...b.floor];
    const dim = new Map<readonly number[], boolean>();
    /** 같은 평면으로 이어진 데에 가려진 면이 있나(이어진 무리마다 한 번만 본다) */
    const dimmed = (f: number): boolean => {
      const l = sheet(f);
      let yes = dim.get(l);
      if (yes === undefined) dim.set(l, (yes = l.some((g) => lost.has(g))));
      return yes;
    };
    // 끝이 둥근 홈의 평평한 바닥도 가려진 데가 있으면 그 옆의 휜 면과 한 면이다
    const curvy = new Set([...sloped, ...wall, ...floors.filter((f) => tilt(f) < 0.9999 || (lost.size && dimmed(f)))].filter((f) => !read(f)));
    const eachBend = (f: number, see: (g: number, by: number) => void): void =>
      eachEdge(net, f, (_i, _j, _key, g) => {
        const by = curvy.has(g) ? sign.get(f)! * sign.get(g)! * dot(faces.n[f]!, faces.n[g]!) : 0;
        if (by > 0.8) see(g, by);
      });
    const bent = (f: number): boolean => {
      let yes = false;
      eachBend(f, (_, by) => (yes ||= by < 0.9999));
      return yes;
    };
    const loose = [...a.bevel, ...b.bevel, ...floors.filter((f) => curvy.has(f) && bent(f))].filter((f) => !read(f));
    const edge = loose.length ? this.edging(net, loose, all, flat3, z, tilt, level) : new Set<number>();
    for (const f of loose) if (skirt.has(f)) edge.add(f);
    /** 모르는 구멍이 홈에 드러난 것(가려진 데가 있다)과, 넓은 면에서 비스듬히 깎은 것 */
    const [stray, bowed] = [new Set<number>(), new Set<number>()];
    for (const seed of loose) {
      if (stray.has(seed) || bowed.has(seed)) continue;
      const got = new Set([seed]);
      if (!edge.has(seed)) for (const f of got) eachBend(f, (g) => void (edge.has(g) || got.add(g)));
      const to = !edge.has(seed) && [...got].some((f) => lost.has(f) || veil.has(f)) ? stray : bowed;
      for (const f of got) to.add(f);
    }
    // 573차: 끝이 뾰족한 구멍과 접시 자리, 그다음 V홈
    const slanted = loose.filter((f) => !edge.has(f) && !stray.has(f));
    const cones: Cone[] = [];
    /** 끝이 뾰족한 구멍의 곧은 벽의 고리와 cones의 차례 */
    const drills: { ring: Ring; cone: number }[] = [];
    for (const { cone, faces: l, caps: end, ring } of conesOf(faces, net, slanted, carving, this.tols)) {
      if (ring) drills.push({ ring, cone: cones.length });
      cones.push({ ...cone, c: place(cone.c) });
      for (const f of l) known.add(f);
      for (const f of end) caps.add(f);
    }
    dig(slanted.filter((f) => !known.has(f)));
    // 584차: 비스듬한 끝까지 간 V홈의 벽은 그 끝의 면과 이어져 있어 바깥 옆면으로 묶였다
    if (skirt.size) dig([...edge].filter((f) => !skirt.has(f)));
    for (const f of edge) if (known.has(f)) edge.delete(f);
    for (const f of flanks) edge.add(f);
    /**
     * 584차: 비스듬한 바깥 옆면 너머로만 보이는 면 — 연귀로 자른 끝까지 간 옆면 홈의 아래쪽 벽은 위에서 끝이 조금 보인다. 넓은 면에서 판 홈이 아니다
     * (전에는 그 조각을 옆면 홈의 벽까지 깊은 홈으로 적고 DXF에도 넣었다)
     */
    const peek = new Set<number>();
    for (const s of skirt.size ? [a, b] : []) {
      const lids = s.bevel.filter((f) => skirt.has(f));
      for (const f of [...s.floor, ...s.bevel, ...s.lean]) if (!known.has(f) && !skirt.has(f) && s.bits.get(f)?.length && s.bits.get(f)!.every((l) => l.every((p) => lids.some((g) => Math.abs(highAt(g, p) - (lo + hi) / 2) <= T / 2 + level)))) peek.add(f);
    }
    /** 홈의 바닥에 드러난 구멍의 면 */
    const cave = (f: number): boolean => used.has(f) || stray.has(f) || peek.has(f);
    // 홈: 깊이마다. 바닥 안의 구멍 가운데 더 깊이 내려가는 것은 그 구멍의 고리가 따로 있으므로 뺀다
    const unit = fileUnit(mm);
    const pockets: { ring: Ring; z: number; up: 1 | -1; cone?: number; own?: true; skew?: true }[] = [];
    for (const { ring, cone } of drills) {
      const { up, z0, z1 } = cones[cone]!;
      const [deep, tip] = (up > 0 ? [T - z0, T - z1] : [z0, z1]).map((v) => v * unit.scale) as [number, number];
      pockets.push({ ring: { ...ring, layer: carveLayer('tip', deep, tip, up < 0, unit.unit) }, z: z0, up, cone });
    }
    const depths = new Set<number>();
    // 573차: V홈 등의 바닥의 꼭짓점(그 고리는 홈으로 두되 견주기에서 두 번 세지 않는다)
    const v3 = (p: ArrayLike<number>): string => [p[0]!, p[1]!].map((v) => Math.round(v / level)).join();
    // 586차: 주먹장 홈과 T홈의 바닥은 입구로 보이는 데만 고리가 되므로 그 조각의 꼭짓점도(전에는 그 바닥을 네모난 홈으로 한 번 더 셌다)
    const beds = new Set([a, b].flatMap((s) => s.floor.filter((f) => known.has(f)).flatMap((f) => [...net.rim.get(f)!.map((i) => v3(flat4(i))), ...(s.bits.get(f) ?? []).flat().map(v3)])));
    /** 읽지 못한 비스듬한 면의 꼭짓점 → 그 높이들 */
    const slopes = new Map<string, number[]>();
    for (const f of slanted) if (!known.has(f) && !edge.has(f)) for (const i of net.rim.get(f)!) push(slopes, v3(flat4(i)), z(i) - lo);
    for (const [s, over] of [[a, true], [b, false]] as const) {
      const by: { d: number; f: number[] }[] = [];
      for (const f of s.floor.filter((f) => !cave(f) && !bowed.has(f) && !caps.has(f)).sort((x, y) => mid(x) - mid(y))) {
        const d = over ? hi - mid(f) : mid(f) - lo;
        const last = by[by.length - 1];
        if (last && Math.abs(last.d - d) <= level) last.f.push(f);
        else by.push({ d, f: [f] });
      }
      const flats: Flat[] = [];
      for (const { f } of by) {
        const r = this.flatten(net, f, flat4, tol, s);
        if (!r) return bad();
        flats.push(r);
      }
      let made = by.map(({ d }, k) => ({ d, r: flats[k]! }));
      const dug = [...s.floor, ...s.bevel, ...s.lean].filter((f) => cave(f) && !peek.has(f));
      if (dug.length || s.chips.length) {
        const bits = dug.flatMap((f) => (s.bits.get(f) ?? flaps([f]).map((x) => x.p)).map((p) => ({ p, own: used.has(f), d: p.reduce((m, v) => Math.max(m, over ? hi - highAt(f, v) : highAt(f, v) - lo), 0) })));
        const other = [...s.floor.filter((f) => bowed.has(f) || caps.has(f)), ...s.bevel].filter((f) => !cave(f)).concat([...s.floor, ...s.bevel, ...s.lean].filter((f) => peek.has(f)));
        const face = this.flatten(net, s.face, flat4, tol);
        const slant = other.length ? this.flatten(net, other, flat4, tol, s) : null;
        /** 바닥마다 구멍의 면과 맞닿은 변 */
        const seams = by.map(({ f }) => {
          const out: Part[] = [];
          for (const x of f) eachEdge(net, x, (i, j, _, g) => void (g >= 0 && cave(g) && out.push({ a: flat4(i), b: flat4(j) })));
          return out;
        });
        const real = [...s.face, ...s.floor, ...s.bevel].filter((f) => !s.bits.has(f)).flatMap((f) => net.rim.get(f)!.map(flat4));
        const x = face && this.patch(whole, slant ? [face, slant] : [face], made, seams, bits, real, level);
        if (x) made = x;
        else if (dug.length) return bad();
      }
      for (const { d, r } of made) {
        // 그 고리의 옆면이 바닥보다 위로 서면 남은 섬이다
        const rises = new Set<number>();
        const spot = spotOf(r);
        for (const w of wall) {
          const [x, y] = at.get(w)!;
          if (!(over ? y > hi - d + level : x < lo + d - level)) continue;
          const rim = net.rim.get(w)!;
          for (let k = 0; k < rim.length; k += 2) {
            const [i, j] = [spot(rim[k]!), spot(rim[k + 1]!)];
            if (i >= 0 && j >= 0 && i !== j) rises.add(edgeKey(i, j));
          }
        }
        depths.add(Number((d * mm + 1e-6).toFixed(1)));
        const [own, skew]: [boolean[], boolean[]] = [[], []];
        const tilted = (v: number): boolean => !!slopes.get(v3(r.weld.p[v]!))?.some((h) => Math.abs(h - (over ? T - d : d)) <= level);
        const list = trace(r, (size, loop) => {
          if (size <= 0 && !loop.some((v, k) => rises.has(edgeKey(v, loop[(k + 1) % loop.length]!)))) return null;
          own.push(loop.every((v) => beds.has(v3(r.weld.p[v]!))));
          skew.push(slopes.size > 0 && loop.some((v, k) => tilted(v) && tilted(loop[(k + 1) % loop.length]!)));
          return `${over ? 'POCKET' : 'BACK'}_${depthName(d * unit.scale, unit.unit)}`;
        });
        list.forEach((ring, k) => pockets.push({ ring, z: over ? T - d : d, up: over ? 1 : -1, ...(own[k] ? { own: true } : {}), ...(skew[k] ? { skew: true } : {}) }));
      }
    }
    const cuts = pockets.map((p) => p.ring);
    guessed += guess(cuts);
    const turned = settle([...outer, ...cuts], outer.length);
    const box = reachOf(turned.slice(0, outer.length));
    const [L, W] = [box[2] - box[0], box[3] - box[1]];
    // 뒤집어 본 것: 재질·자리
    /** 574차: 바깥을 보는 쪽의 재질. 그쪽을 칠하지 않았으면 안쪽의 것(전에는 앞면부터 보아, 뒤집힌 면에서 안팎이 다르면 보이지 않는 안쪽 재질을 적었다) */
    const outside = (f: number): number => paint.seen(faces.item[f]!, sign.get(f)! < 0);
    const matOf = cached3((f) => outside(f) || paint.seen(faces.item[f]!, sign.get(f)! > 0));
    const matsOf = (fs: readonly number[]): string => [...new Set(fs.map(matOf))].sort((x, y) => x - y).join();
    // 옆면 구멍과 홈의 벽과 바닥은 판의 옆면이 아니다(재질도, 견줄 자리도 — 원의 토막이 놓인 각은 같은 판마다 다르다)
    const rind = used.size ? wall.filter((w) => !used.has(w)) : wall;
    const main = new Map<string, number>();
    const matText = (f: number): string => String(matOf(f));
    for (const w of rind) main.set(matText(w), (main.get(matText(w)) ?? 0) + faces.area[w]!);
    // 574차: 넓이가 거의 같으면 이름의 차례로 — 두 재질을 똑같이 나눠 칠한 정사각형 판이 계산의 끝자리에 따라 다른 부품으로 갈리지 않게(번호는 파일마다 다르다)
    const widest = [...main.values()].reduce((m, v) => Math.max(m, v), 0);
    const common = [...main].flatMap(([m, v]) => (v >= 0.999 * widest ? [m] : [])).sort((x, y) => (paint.names[Number(x)]! < paint.names[Number(y)]! ? -1 : 1))[0] ?? '';
    // 574차: 비스듬한 옆면의 재질. 칠하지 않은 것과 넓은 면의 재질은 갈라 보지 않는다('' — 전과 같은 묶음)
    const bare = new Set([0, ...[...a.face, ...b.face].map(matOf)]);
    const rims = [...edge].filter((f) => !read(f));
    const bevelMat = (f: number): string => (bare.has(matOf(f)) ? '' : String(matOf(f)));
    const trim = rims.filter((f) => bevelMat(f));
    const marks = marksOf(turned.slice(0, outer.length), 0, 0, (0.05 * 1) / mm, 0.2 / mm);
    pockets.forEach((p, k) => {
      for (const m of marksOf([turned[outer.length + k]!], p.z, p.up, 0.05 / mm, 0.2 / mm)) marks.push(m);
    });
    const point = (f: number, kind: string, dir: -1 | 0 | 1): void => void marks.push({ p: place(frame.flat(faces.c[f]!)), z: height(faces.c[f]!), kind, size: 0, up: dir, weak: false });
    // 572차: 비스듬한 옆면(bevel)과 넓은 면에서 비스듬히 깎은 것(vee)을 갈라 적는다 — 앞 판과 견줄 때 앞의 것은 다시 자르고 뒤의 것은 다시 깎는다
    for (const [s, dir] of [[a, 1], [b, -1]] as const) for (const f of s.bevel) if (!read(f)) point(f, edge.has(f) ? 'bevel' : 'vee', dir);
    const odd = inner.filter((f) => !read(f));
    for (const f of odd) point(f, 'side', 0);
    for (const x of bores) for (const m of boreMarks(x)) marks.push(m);
    for (const x of slots) for (const m of slotMarks(x)) marks.push(m);
    for (const x of cones) for (const m of coneMarks(x)) marks.push(m);
    for (const x of trenches) for (const m of trenchMarks(x, T)) marks.push(m);
    /** 585차: 같은 재질로 한 평면에 이어진 면은 한 자리로(가운데) — 칠한 옆면에 선 하나를 더 그은 것만으로 재질의 자리가 다르다고 하지 않게 */
    const painted = (l: readonly number[], mat: (f: number) => string): void => {
      const rest = new Set(l);
      for (const seed of l) {
        if (!rest.delete(seed)) continue;
        const got = [seed];
        for (const f of got) eachEdge(net, f, (_i, _j, _key, g) => void (rest.has(g) && mat(g) === mat(seed) && Math.abs(dot(faces.n[f]!, faces.n[g]!)) > 1 - 1e-6 && rest.delete(g) && got.push(g)));
        const area = got.reduce((s, f) => s + faces.area[f]!, 0);
        const c = [0, 1, 2].map((k) => got.reduce((s, f) => s + faces.area[f]! * faces.c[f]![k]!, 0) / area) as V3;
        marks.push({ p: place(frame.flat(c)), z: height(c), kind: `mat${mat(seed)}`, size: 0, up: 0, weak: false });
      }
    };
    painted(rind.filter((w) => matText(w) !== common), matText);
    const base = bare.has(Number(common)) ? '' : common;
    painted(rims.filter((f) => bevelMat(f) !== base), (f) => bevelMat(f) || '0');
    // 568차: 빈 데는 벽마다(선으로 나눠 그린 벽은 하나로) 가운데와 크기로 견준다
    const deepest: P2[] = [];
    for (const { list: l, sign: s } of voids) {
      const wallOf = sheetsOf(faces, net, s, this.tols.flatTol);
      const done = new Set<number>();
      for (const f of l) {
        if (done.has(f)) continue;
        const all = wallOf(f);
        const area = all.reduce((n, g) => n + faces.area[g]!, 0);
        for (const g of all) done.add(g);
        const c = [0, 1, 2].map((k) => all.reduce((n, g) => n + faces.area[g]! * faces.c[g]![k]!, 0) / area) as V3;
        const p = place(frame.flat(c));
        marks.push({ p, z: height(c), kind: 'void', size: Math.sqrt(area), up: 0, weak: false });
        deepest.push([...p]);
      }
    }
    /** 그쪽에서 깎을 넓이 */
    const dugOut = (s: Skin): number => [...s.floor, ...s.bevel.filter(cave)].filter((f) => !peek.has(f)).reduce((n, f) => n + amount(s, f), 0);
    const { c, spin } = weigh(turned.slice(0, outer.length));
    const local = (p: V3): V3 => [...place(frame.flat(p)), height(p)];
    const at0 = local(frame.o);
    // 579차: 길이를 따라 비스듬한 옆면(모깎기·둥글리기)이 겉면의 폭에서 차지하는 몫. 끝을 비스듬히 자른 것은 세지 않는다
    const headed = (f: number): V3 => {
      const [p, q] = [local(faces.c[f]!), local(faces.c[f]!.map((v, k) => v + faces.n[f]![k]!) as V3)];
      return [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    };
    const beside = (f: number): boolean => {
      const [x, y] = headed(f);
      return Math.abs(y) > Math.abs(x);
    };
    const shorn = [a, b].reduce((m, s) => Math.max(m, s.bevel.reduce((n, f) => n + (edge.has(f) && beside(f) ? amount(s, f) : 0), 0) / area), 0);
    // 579차: 끝을 통째로 비스듬히 자른 각. 겉면에서 본 그 면들이 폭 × 기운 거리를 채워야 끝을 다 자른 것이다(모서리만 깎은 것은 아니다)
    const tiltOf = (f: number): { end: 0 | 1; angle: number } => {
      const n = headed(f);
      return { end: n[0] < 0 ? 0 : 1, angle: Math.round(1e4 * Math.atan2(Math.abs(n[2]), Math.abs(n[0]))) / 1e4 };
    };
    const ends: [number, number] = [0, 0];
    for (const s of [a, b]) {
      const seen: [Map<number, number>, Map<number, number>] = [new Map(), new Map()];
      for (const f of s.bevel) {
        if (!edge.has(f) || beside(f)) continue;
        const { end, angle } = tiltOf(f);
        const by = seen[end];
        by.set(angle, (by.get(angle) ?? 0) + amount(s, f));
      }
      seen.forEach((by, k) => {
        for (const [angle, sum] of by) if (sum > 0.98 * W * T * Math.tan(angle)) ends[k] = s === a ? angle : -angle;
      });
    }
    const nicked = [...edge].some((f) => {
      if (beside(f)) return true;
      const x = tiltOf(f);
      return Math.abs(Math.abs(ends[x.end]) - x.angle) > 1e-3;
    });
    const axes = [0, 1, 2].map((k) => local(frame.o.map((v, i) => v + (i === k ? 1 : 0)) as V3).map((v, i) => v - at0[i]!));
    const axis = (i: number): V3 => axes.map((a) => a[i]!) as V3;
    for (const m of marks) m.p = [m.p[0] - c[0], m.p[1] - c[1]];
    const away = turned.filter((r) => r.layer !== 'OUTLINE').map((r) => gap(middle(r), c));
    for (const x of bores) away.push(gap(x.a, c));
    for (const x of slots) away.push(gap([(x.a[0] + x.b1[0]) / 2, (x.a[1] + x.b1[1]) / 2], c));
    for (const p of deepest) away.push(gap(p, c));
    for (const x of cones) away.push(gap(x.c, c));
    for (const x of trenches) away.push(gap(half(x.a, x.b), c));
    return {
      up: dugOut(a),
      down: dugOut(b),
      plate: {
        node,
        size: [L, W, T],
        deep: volume / area,
        spin,
        far: away.length ? [away.reduce((s, d) => s + d, 0) / away.length, away.reduce((m, d) => Math.max(m, d), 0)] : [0, 0],
        rings: turned,
        marks,
        mats: [matsOf(a.face), matsOf(b.face), matsOf(trim.length ? [...rind, ...trim] : rind)],
        ...this.trimmed(net, whole, turned, { wall: rind, bevel: rims, level, outside, z, lo, flat3: flat4, place, frame, sign }),
        holes: outer.length - 1,
        depths: [...depths].sort((x, y) => x - y),
        rough,
        guessed,
        bores,
        slots,
        cones,
        trenches,
        side: odd.length > 0 || stray.size > 0,
        hidden: odd.length > 0 ? cut.hidden : stray.size > 0,
        slope: edge.size > 0,
        // 585차: 비스듬한 끝과 이어져 바깥 옆면으로 묶인 것 가운데 V홈의 벽이 남았으면 그것도 있다고 알린다
        tilt: slanted.some((f) => !known.has(f) && !flanks.has(f)) || (edge.size > 0 && valleys.some((l) => [...l].some((f) => edge.has(f) && !skirt.has(f) && !flanks.has(f)))),
        cavity: voids.length > 0,
        pose: { u: axis(0), v: axis(1), n: axis(2), o: frame.o, at: at0 },
        cuts: pockets.map((p) => ({ z: p.z, up: p.up, ...(p.cone === undefined ? {} : { cone: p.cone }), ...(p.own ? { own: p.own } : {}), ...(p.skew ? { skew: p.skew } : {}) })),
        dark: [...odd, ...stray].flatMap((f) => net.rim.get(f)!.map((v) => net.weld.p[v]!)),
        pads: [],
        tol,
        fill: volume / (L * W * T),
        shorn,
        ...(ends[0] || ends[1] ? { lean: ends } : {}),
        nicked,
      },
    };
  }

  /** 579차: 안쪽 고리 가운데 가려진 바닥 floors가 통째로 들어가 절반 넘게 채우는 것 */
  private shut(net: Net, loops: readonly (readonly P2[])[], floors: readonly number[], flat3: (i: number) => P2, level: number): Set<number> {
    if (loops.length < 2 || !floors.length) return new Set();
    const [holder, fill, within] = [holderOf(loops), new Map<number, number>(), new Map<number, ReturnType<typeof insideOf>>()];
    for (const f of floors) {
      const rim = net.rim.get(f)!.map(flat3);
      const k = holder(rim.reduce((m, p): P2 => [m[0] + p[0] / rim.length, m[1] + p[1] / rim.length], [0, 0] as P2));
      if (k < 0 || areaOf(loops[k]!) > 0) continue;
      const inside = within.get(k) ?? insideOf([loops[k]!]);
      within.set(k, inside);
      if (rim.every((p) => inside(p, level))) fill.set(k, (fill.get(k) ?? 0) + this.faces.area[f]!);
    }
    return new Set([...fill].flatMap(([k, a]) => (2 * a > -areaOf(loops[k]!) ? [k] : [])));
  }

  /** 574차: 옆면에 칠한 재질이 바깥 둘레의 어디에 있나와, 둥글지 않은 관통 구멍의 둘레에 칠한 길이 */
  private trimmed(net: Net, all: Flat, turned: readonly Ring[], { wall, bevel, level, outside, z, lo, flat3, place, frame, sign }: { wall: readonly number[]; bevel: readonly number[]; level: number; outside: (f: number) => number; z: (i: number) => number; lo: number; flat3: (i: number) => P2; place: (p: P2) => P2; frame: Frame; sign: ReadonlyMap<number, number> }): Pick<Plate, 'rims' | 'inner' | 'holed'> {
    const { faces } = this;
    const out: Pick<Plate, 'rims' | 'inner' | 'holed'> = { rims: [], inner: [] };
    if (![...wall, ...bevel].some(outside)) return out;
    const at = cached((i) => place(flat3(i)));
    const flat = (p: V3): P2 => place(frame.flat(p));
    /** 바깥을 보는 쪽 */
    const away = (f: number): P2 => {
      const [c, n, s] = [faces.c[f]!, faces.n[f]!, sign.get(f)!];
      const [p, q] = [flat(c), flat([c[0] + s * n[0], c[1] + s * n[1], c[2] + s * n[2]])];
      return [q[0] - p[0], q[1] - p[1]];
    };
    const strips: Strip[] = wall.map((f) => {
      const rim = net.rim.get(f)!;
      const [a, b] = ends(rim.map(at));
      /** 585차: 그 자리에 세운 줄이 옆면의 둘레를 지나는 높이들. 둘씩이 덮은 데다 */
      const tall = (p: P2): P2[] => {
        const u = (q: P2): number => (q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1]);
        const [me, l] = [u(p), [] as number[]];
        for (let k = 0; k < rim.length; k += 2) {
          const [i, j] = [rim[k]!, rim[k + 1]!];
          const [s, e] = [u(at(i)), u(at(j))];
          if (s > me !== e > me) l.push(z(i) + ((z(j) - z(i)) * (me - s)) / (e - s) - lo);
        }
        l.sort((x, y) => x - y);
        return Array.from({ length: l.length >> 1 }, (_, k): P2 => [l[2 * k]!, l[2 * k + 1]!]);
      };
      return { a, b, out: away(f), mat: outside(f), tall };
    });
    for (const f of bevel) {
      const [rim, push, mat] = [net.rim.get(f)!, away(f), outside(f)];
      for (let k = 0; k < rim.length; k += 2) if (Math.abs(z(rim[k]!) - z(rim[k + 1]!)) <= level) strips.push({ a: at(rim[k]!), b: at(rim[k + 1]!), out: push, mat, edge: true });
    }
    // 토막의 끝은 모두 고리의 점이다
    for (const [i, loop] of all.loops.entries()) {
      const ring = turned[i]!;
      if (ring.layer !== 'OUTLINE' && roundish(ring, level)) continue;
      const got = rimsOf(ring, loop.map((v) => place(all.q(v))), strips, level);
      if (ring.layer === 'OUTLINE') {
        out.rims = got;
        continue;
      }
      if (got.length) (out.holed ??= []).push({ ring: i, rims: got });
      for (const { mat, from, to } of got) {
        const x = out.inner.find(([m]) => m === mat);
        if (x) x[1] += to - from;
        else out.inner.push([mat, to - from]);
      }
    }
    return out;
  }

  /** 조각들이나 그것들이 이룬 자리 가운데 폭이 wide보다 넓은 것이 있나(길고 가는 자리에 넓은 데가 조금 달린 것은 고리만 보면 놓친다) */
  private broad(net: Net, bits: readonly P2[][], wide: number): boolean {
    const over = (l: readonly P2[]): boolean => areaOf(l) > (wide / 2) * roundOf(l);
    if (bits.some(over)) return true;
    const r = bits.length ? this.flatten(net, [], () => [0, 0], this.tols.tol, undefined, bits) : null;
    return !!r && r.loops.some((l) => over(l.map(r.q)));
  }

  /**
   * 585차: 비스듬한 끝의 면을 파먹은 홈의 점들 → 그 면이 가장 바깥까지 간 줄(홈이 없었으면 끝이었을 줄)로 옮긴 자리. sides: 한쪽에서 보이는 것, 그쪽 V홈의 벽, 맞은편에서 보이는 것, 보는 쪽
   * 바닥의 점은 바닥의 옆 변을 따라 곧게 옮기고, V홈의 가장 깊은 점은 줄에 내린 발로 옮긴다. 그 밖의 꼴(둥근 구멍 등)이 이어져 있거나 바닥이 일부만 보이면(주먹장 홈) 그 면은 그대로 둔다. 셈의 양: 비스듬한 면의 변의 수
   */
  private slid(net: Net, sides: readonly (readonly [Skin, ReadonlySet<number>, Skin, 1 | -1])[], z: (i: number) => number, flat3: (i: number) => P2, level: number): Map<number, P2> {
    const out = new Map<number, P2>();
    const { n } = this.faces;
    const along = (f: number, g: number): boolean => Math.abs(dot(n[f]!, n[g]!)) > 1 - 1e-6;
    for (const [s, grooved, under, up] of sides) {
      const [rest, beds] = [new Set(s.bevel.filter((f) => !grooved.has(f) && !s.bits.has(f))), new Set(under.floor)];
      const high = (i: number): number => up * z(i);
      for (const seed of rest) {
        rest.delete(seed);
        const sheet = new Set([seed]);
        for (const f of sheet) eachEdge(net, f, (_i, _j, _key, g) => void (rest.has(g) && along(f, g) && rest.delete(g) && sheet.add(g)));
        /** 끝의 면의 둘레 */
        const rim: { i: number; j: number; g: number }[] = [];
        let [low, top] = [Infinity, -Infinity];
        for (const f of sheet)
          eachEdge(net, f, (i, j, _key, g) => {
            for (const v of [i, j]) [low, top] = [Math.min(low, high(v)), Math.max(top, high(v))];
            if (!sheet.has(g)) rim.push({ i, j, g });
          });
        const flat = ({ i, j }: { i: number; j: number }): boolean => Math.abs(z(i) - z(j)) <= level;
        const base = rim.filter((x) => flat(x) && high(x.i) <= low + level && !beds.has(x.g)).sort((x, y) => gap(flat3(y.i), flat3(y.j)) - gap(flat3(x.i), flat3(x.j)))[0];
        const eaten = rim.filter((x) => flat(x) && high(x.i) > low + level && beds.has(x.g));
        if (!base || top - low <= 2 * level || eaten.some((x) => under.bits.has(x.g))) continue;
        const [o, q] = [flat3(base.i), flat3(base.j)];
        const l = gap(o, q);
        if (l <= level) continue;
        const e: P2 = [(q[0] - o[0]) / l, (q[1] - o[1]) / l];
        const across = (p: P2): number => (p[0] - o[0]) * e[1] - (p[1] - o[1]) * e[0];
        const foot = (p: P2): P2 => [p[0] - across(p) * e[1], p[1] + across(p) * e[0]];
        const near = new Map<number, { i: number; j: number; g: number }[]>();
        for (const x of rim) for (const v of [x.i, x.j]) near.set(v, [...(near.get(v) ?? []), x]);
        const to = new Map<number, P2>();
        const other = (x: { i: number; j: number }, v: number): number => (x.i === v ? x.j : x.i);
        for (const x of eaten)
          for (const v of [x.i, x.j]) {
            if (to.has(v)) continue;
            // 바닥의 둘레에서 끝의 면에 닿지 않은 변
            const sides: P2[] = [];
            eachEdge(net, x.g, (i, j, _key, g) => void ((i === v || j === v) && !sheet.has(g) && !(g >= 0 && along(x.g, g)) && sides.push(flat3(i === v ? j : i))));
            const p = flat3(v);
            const [w] = sides;
            const [s0, s1] = [across(p), w ? across(w) : 0];
            to.set(v, w && Math.abs(s1 - s0) > 1e-3 * gap(p, w) ? [w[0] + ((p[0] - w[0]) * s1) / (s1 - s0), w[1] + ((p[1] - w[1]) * s1) / (s1 - s0)] : foot(p));
          }
        /** 그 변이 아래로 내려가 닿은 점 */
        const down = (v: number): number[] => near.get(v)!.filter((x) => !flat(x) && high(other(x, v)) < high(v)).map((x) => other(x, v));
        for (const [v, l] of near) if (!to.has(v) && l.length === 2 && high(v) > low + level) {
          const d = down(v);
          const at = (i: number): number => (flat3(i)[0] - o[0]) * e[0] + (flat3(i)[1] - o[1]) * e[1];
          // V홈의 가장 깊은 점: 두 변이 모두 곧바로 줄까지 내려간다
          if (d.length === 2 && d.every((w) => high(w) <= low + level) && (at(v) - at(d[0]!)) * (at(v) - at(d[1]!)) < 0) to.set(v, foot(flat3(v)));
        }
        // 옮길 점에서 내려간 변은 줄에서 끝나거나 함께 옮길 점에서 끝난다. 아니면 모르는 꼴이다
        if ([...to.keys()].some((v) => down(v).some((w) => high(w) > low + level && !to.has(w)))) continue;
        for (const [v, p] of to) out.set(v, p);
      }
    }
    return out;
  }

  /** 585차: 비스듬한 면 가운데 V홈의 벽 — 넓은 면에 나란한 변에서 다른 비스듬한 면과 함께 같은 쪽으로 멀어지는 것(그 변이 홈의 바닥이다)과, 같은 평면으로 이어진 것(선으로 나눈 벽) */
  private grooved(net: Net, bevel: ReadonlySet<number>, floor: readonly number[], up: 1 | -1, z: (i: number) => number, flat3: (i: number) => P2, level: number): Set<number> {
    const flat = (i: number, j: number): boolean => Math.abs(z(i) - z(j)) <= level && gap(flat3(i), flat3(j)) > 4 * Math.abs(z(i) - z(j)) + level;
    const over = (f: number, i: number): number => net.rim.get(f)!.reduce((m, v) => (Math.abs(z(v) - z(i)) > Math.abs(m) ? z(v) - z(i) : m), 0);
    const out = new Set<number>();
    for (const f of bevel) eachEdge(net, f, (i, j, _key, g) => void (bevel.has(g) && flat(i, j) && over(f, i) * over(g, i) > 0 && out.add(f)));
    // 586차: 바닥이 평평한 것은 한 바닥에서 서로 마주 보고 올라오는 두 면이다. 가운데가 도드라진 문판의 비스듬한 네 변처럼 등지고 올라오는 것은 아니다
    const rest = new Set(bevel.size ? floor : []);
    for (const seed of rest) {
      const bed = new Set([seed]);
      const walls: { f: number; m: P2; u: P2 }[] = [];
      for (const f of bed) {
        rest.delete(f);
        eachEdge(net, f, (i, j, _key, g) => {
          if (rest.has(g) && flat(i, j)) bed.add(g);
          if (!bevel.has(g) || !flat(i, j) || over(g, i) * up <= level) return;
          const [p, q] = [flat3(i), flat3(j)];
          const [l, m] = [gap(p, q), half(p, q)];
          const w: P2 = [(p[1] - q[1]) / l, (q[0] - p[0]) / l];
          const far = net.rim.get(g)!.reduce((k, v) => { const d = (flat3(v)[0] - m[0]) * w[0] + (flat3(v)[1] - m[1]) * w[1]; return Math.abs(d) > Math.abs(k) ? d : k; }, 0);
          walls.push({ f: g, m, u: far > 0 ? w : [-w[0], -w[1]] });
        });
      }
      /** 바닥에서 멀어지는 쪽(0.1°쯤의 칸) → 그쪽으로 가장 먼 자리 */
      const most = new Map<number, number>();
      const turn = Math.round((2 * Math.PI) / 2e-3);
      const way = (x: number, y: number, k = 0): number => (Math.round(Math.atan2(y, x) / 2e-3) + k + 2 * turn) % turn;
      for (const { m, u } of walls) most.set(way(...u), Math.max(most.get(way(...u)) ?? -Infinity, m[0] * u[0] + m[1] * u[1]));
      for (const { f, m, u } of walls) if ([-1, 0, 1].some((k) => (most.get(way(-u[0], -u[1], k)) ?? -Infinity) > level - m[0] * u[0] - m[1] * u[1])) out.add(f);
    }
    const { n } = this.faces;
    for (const f of out) eachEdge(net, f, (_i, _j, _key, g) => void (bevel.has(g) && Math.abs(dot(n[f]!, n[g]!)) > 1 - 1e-6 && out.add(g)));
    return out;
  }

  /** 면이 놓인 평면: 판 밖의 한 점에서 내린 수선의 발로 알아본다 */
  private footing([first]: Iterable<number>): (f: number) => V3 {
    const { n, c } = this.faces;
    const far = c[first!]!.map((v, k) => v + [2e3, 3e3, 5e3][k]! / this.mm) as V3;
    return (f) => {
      const d = dot(n[f]!, c[f]!) - dot(n[f]!, far);
      return far.map((v, k) => v + d * n[f]![k]!) as V3;
    };
  }

  /** 586차: V홈의 벽과, 떨어져 있어도 그 벽과 한 평면인 비스듬한 면 — 접는 상자를 편 판에서 V 날이 날개의 끝까지 지나가며 깎은 것이다. 완만한 날(120°)이면 두께의 1.2배보다 옆으로 넓다 */
  private swept(bevel: readonly number[], grooved: ReadonlySet<number>, level: number): ReadonlySet<number> {
    if (!grooved.size || grooved.size === bevel.length) return grooved;
    const foot = this.footing(bevel);
    const feet = new Weld(level);
    for (const f of grooved) feet.id(foot(f));
    return new Set([...grooved, ...bevel.filter((f) => !grooved.has(f) && feet.id(foot(f), false) >= 0)]);
  }

  /** 585차: 접는 상자처럼 V홈이 판의 비스듬한 끝으로 이어지면 홈의 벽과 끝의 면이 한 평면이다 — 홈의 벽은 넣지 않는다. 584차: 비스듬한 면 가운데, 넓은 면에 나란한 변이 바깥 윤곽에 놓였거나 나란한 변으로 그런 면에 이어진 것(모깎기의 토막들)과 그 토막의 번호 */
  private skirting(net: Net, bevel: ReadonlySet<number>, grooved: ReadonlySet<number>, z: (i: number) => number, on: (p: P2) => number, flat3: (i: number) => P2, level: number): Map<number, number> {
    const out = new Map<number, number>();
    const flat = (i: number, j: number): boolean => Math.abs(z(i) - z(j)) <= level && gap(flat3(i), flat3(j)) > 4 * Math.abs(z(i) - z(j)) + level;
    const free = [...bevel].filter((f) => !grooved.has(f));
    for (const f of free)
      eachEdge(net, f, (i, j) => {
        if (out.has(f) || !flat(i, j)) return;
        const part = on(half(flat3(i), flat3(j)));
        if (part >= 0) out.set(f, part);
      });
    const loose = new Set(free);
    for (const [f, part] of out) eachEdge(net, f, (i, j, _key, g) => void (loose.has(g) && !out.has(g) && flat(i, j) && out.set(g, part)));
    if (!out.size || out.size === free.length) return out;
    // 홈이 비스듬한 끝을 가로질러 둘로 나눈 것은 같은 평면의 것끼리
    const foot = this.footing(bevel);
    const [feet, parts] = [new Weld(level), [] as number[]];
    for (const [f, part] of out) parts[feet.id(foot(f))] = part;
    for (const f of free) {
      const like = out.has(f) ? -1 : feet.id(foot(f), false);
      if (like >= 0) out.set(f, parts[like]!);
    }
    return out;
  }

  /** 비스듬한 면 가운데 바깥 옆면의 것: 넓은 면에 나란한 변이 바깥 윤곽에 놓인 면과, 거기서 비스듬한 면으로 이어진 면(모깎기의 토막들). 윤곽까지 뻗은 V홈은 닿은 변이 기울어 있어 들지 않는다 */
  private edging(net: Net, loose: readonly number[], all: Flat, flat3: (i: number) => P2, z: (i: number) => number, tilt: (f: number) => number, level: number): Set<number> {
    const edges = all.loops.map((l) => l.map(all.q)).filter((l) => areaOf(l) > 0).flatMap((l) => l.map((a, k): Part => ({ a, b: l[(k + 1) % l.length]! })));
    const on = partAt(edges, level);
    const out = new Set<number>();
    const seen = new Set<number>();
    const mine = new Set(loose);
    for (const seed of loose) {
      if (seen.has(seed) || tilt(seed) >= 0.9999) continue;
      const got = new Set([seed]);
      let outer = false;
      for (const f of got)
        eachEdge(net, f, (i, j, _, g) => {
          const [p, q, h] = [flat3(i), flat3(j), Math.abs(z(i) - z(j))];
          if (h <= level && gap(p, q) > 4 * h + level && on([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]) >= 0) outer = true;
          if (g >= 0 && !got.has(g) && tilt(g) > 0.02 && tilt(g) < 0.9999) got.add(g);
        });
      for (const f of got) seen.add(f);
      if (outer) for (const f of got) if (mine.has(f)) out.add(f);
    }
    return out;
  }

  /**
   * 567차: 옆면 구멍이 드러난 홈을 온전한 모양으로 메운다. 자른 조각을 붙이지 않고 「윤곽 − 겉면 − 비스듬한 면 − 아는 바닥」의 나머지를 고리로 만들어 — 변이 모두 원래 모형의 변이라 틈도 뿔도 생기지 않는다 —
   * 구멍이 든 나머지마다 구멍의 면과 가장 길게 맞닿은 바닥에 더한다. 맞닿은 바닥이 없으면(옆면 구멍까지 뚫은 구멍) 보이는 가장 깊은 데까지의 홈이다.
   * less: 겉면과 비스듬한 면, floors: 깊이마다의 바닥, seams: 바닥마다 구멍의 면과 맞닿은 변, bits: 구멍의 벽과 바닥이 보이는 조각(own: 자리와 크기를 아는 구멍의 것), real: 원래 모형의 점
   */
  private patch(all: Flat, less: readonly Flat[], floors: readonly { d: number; r: Flat }[], seams: readonly Part[][], bits: readonly { p: P2[]; own: boolean; d: number }[], real: readonly P2[], level: number): { d: number; r: Flat }[] | null {
    const { tol } = this.tols;
    const weld = new Weld(tol);
    const q = (i: number): P2 => weld.p[i] as unknown as P2;
    const put = ({ loops, q: from }: Flat): number[][] => loops.map((l) => l.map((v) => weld.id([...from(v), 0])));
    const [whole, gone] = [put(all), less.flatMap(put)];
    const known = floors.map(({ r }) => put(r));
    const left = without(whole, [...gone, ...known.flat()], q, tol);
    if (!left) return null;
    const outer = left.filter((l) => areaOf(l.map(q)) > 0);
    if (!outer.length) return [...floors];
    const holder = holderOf(outer.map((l) => l.map(q)));
    const inner = left.filter((l) => areaOf(l.map(q)) <= 0);
    const inside = new Map<number, number[]>();
    inner.forEach((l, i) => push(inside, holder(half(q(l[0]!), q(l[1]!))), i));
    const edges: Part[] = [];
    const of: number[] = [];
    /** 바닥의 꼭짓점마다 그 바닥의 변으로 이어진 점 */
    const links = new Map<number, number[]>();
    known.forEach((ls, k) => {
      for (const l of ls)
        l.forEach((v, i) => {
          const w = l[(i + 1) % l.length]!;
          if (v === w) return;
          of.push(k);
          edges.push({ a: q(v), b: q(w) });
          push(links, v, w);
          push(links, w, v);
        });
    });
    const [on, seam] = [partAt(edges, 2 * tol), partAt(seams.flat(), 2 * tol)];
    const seamOf = seams.flatMap((l, k) => l.map(() => k));
    const tags = (l: readonly number[]): Side[] =>
      l.map((v, i) => {
        const p = half(q(v), q(l[(i + 1) % l.length]!));
        return { v, k: of[on(p)], m: seamOf[seam(p)] };
      });
    const held = new Map<number, { own: boolean; d: number }>();
    for (const { p, own, d } of bits) {
      const k = holder([p.reduce((n, v) => n + v[0], 0) / p.length, p.reduce((n, v) => n + v[1], 0) / p.length]);
      const x = held.get(k);
      if (k >= 0) held.set(k, { own: own || !!x?.own, d: Math.max(d, x?.d ?? 0) });
    }
    const more = known.map((): number[][] => []);
    const keep = new Set(real.map((p) => weld.id([...p, 0], false)));
    const flat = (l: readonly number[][]): Flat => ({ weld, q, loops: l.map((x) => tidy(spiked(x, q, level), q, keep, tol)).filter((x) => x.length > 2) });
    /** 닿은 바닥이 없는 것: 깊이마다 */
    const alone = new Map<number, { d: number; loops: number[][] }>();
    for (const k of outer.keys()) {
      const { own, d } = held.get(k) ?? { own: false, d: 0 };
      const parts = parted(tags(outer[k]!), links, q, (p) => weld.id([...p, 0]), tol).map((l) => ({ touch: touched(l, q), loops: [l.map((x) => x.v)] }));
      const which = holderOf(parts.map((x) => x.loops[0]!.map(q)));
      for (const l of (inside.get(k) ?? []).map((i) => inner[i]!)) {
        const x = parts[parts.length < 2 ? 0 : which(half(q(l[0]!), q(l[1]!)))];
        if (!x) continue;
        x.loops.push(l);
        for (const [f, n] of touched(tags(l), q)) x.touch.set(f, (x.touch.get(f) ?? 0) + n);
      }
      for (const { touch, loops } of parts) {
        const best = [...touch].sort((x, y) => y[1] - x[1])[0];
        if (best && best[1] > level) for (const l of loops) more[best[0]]!.push(l);
        else if (own) {
          const x = alone.get(Math.round(d / level));
          if (x) for (const l of loops) x.loops.push(l);
          else alone.set(Math.round(d / level), { d, loops });
        }
      }
    }
    const out = [...alone.values()].map(({ d, loops }) => ({ d, r: flat(loops) }));
    for (const [k, l] of known.entries()) {
      const r = more[k]!.length ? without([...l, ...more[k]!], [], q, tol) : null;
      if (!r && more[k]!.length) return null;
      out.push(r ? { d: floors[k]!.d, r: flat(r) } : floors[k]!);
    }
    return out;
  }

  /** 면들을 평면에 눌러 고리로. shown: 일부만 보이는 면은 보이는 조각만, more: 함께 누를 조각 */
  private flatten(net: Net, list: readonly number[], flat3: (i: number) => P2, tol: number, shown?: Shown, more: readonly P2[][] = []): Flat | null {
    const { faces } = this;
    const weld = new Weld(tol);
    const q = (i: number): P2 => weld.p[i] as unknown as P2;
    const id = cached3((i) => weld.id([...flat3(i), 0]));
    const tri: number[] = [];
    const bits: (readonly P2[])[] = [...more];
    /** 자르기 전부터 있던 점 */
    const real = new Set<number>();
    for (const f of list) {
      const own = shown?.bits.get(f);
      if (own) for (const p of own) bits.push(p);
      else
        for (const v of trisOf(faces, net, f)) {
          const i = id(v);
          tri.push(i);
          real.add(i);
        }
    }
    if (bits.length) {
      for (const p of shown?.real ?? []) real.add(weld.id([...p, 0]));
      for (const p of bits) {
        const l = p.map((v) => weld.id([...v, 0]));
        for (let k = 2; k < l.length; k++) tri.push(l[0]!, l[k - 1]!, l[k]!);
      }
    }
    const loops = rings(tri, q, tol);
    if (!loops?.length) return null;
    return { weld, q, loops: bits.length ? loops.map((l) => tidy(l, q, real, tol)) : loops };
  }
}

const half = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** 고리의 점과, 거기서 시작하는 변에 닿은 바닥의 번호. m: 그 변에서 구멍의 면이 바닥과 바로 이어지는 것(단의 벽을 사이에 둔 바닥은 아니다) */
interface Side {
  v: number;
  k: number | undefined;
  m: number | undefined;
}
/** 바닥마다 구멍의 면과 이어진 길이 */
function touched(l: readonly Side[], q: (i: number) => P2): Map<number, number> {
  const out = new Map<number, number>();
  l.forEach(({ v, m }, i) => {
    if (m !== undefined) out.set(m, (out.get(m) ?? 0) + gap(q(v), q(l[(i + 1) % l.length]!.v)));
  });
  return out;
}
/** 깊이가 다른 바닥들에 걸친 자리(구멍이 홈의 단을 넘어간 데)를 바닥끼리의 경계를 곧게 늘인 줄로 나눈다. links: 바닥의 점마다 이어진 점, add: 새 점의 번호 */
function parted(ring: Side[], links: ReadonlyMap<number, readonly number[]>, q: (i: number) => P2, add: (p: P2) => number, tol: number): Side[][] {
  // 구멍의 면과 이어진 바닥이 둘은 되어야 나눌 것이 있다
  const met = new Set(touched(ring, q).keys());
  if (met.size < 2) return [ring];
  const todo = [ring];
  const out: Side[][] = [];
  const done = new Set<number>();
  const whirl = (t: number): number => ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  /** i째 점에서 바닥끼리의 경계를 안쪽으로 늘여 처음 만나는 변에서 가른다 */
  const cut = (l: readonly Side[], from: number): Side[][] | null => {
    const n = l.length;
    const at = (k: number): P2 => q(l[k % n]!.v);
    for (const m of links.get(l[from]!.v) ?? []) {
      const [o, w] = [at(from), q(m)];
      const far = gap(o, w) || 1;
      const [dx, dy] = [(o[0] - w[0]) / far, (o[1] - w[1]) / far];
      // 경계가 고리의 변을 따라가는 데(구멍의 폭이 깊이마다 달라 단에서 턱이 진 곳)는 그 끝까지 간 다음에 뻗는다
      let [i, inward] = [from, false];
      for (let k = 0; k < n; k++) {
        const angle = (x: P2): number => Math.atan2(x[1] - at(i)[1], x[0] - at(i)[0]);
        const [t, open] = [whirl(Math.atan2(dy, dx) - angle(at(i + 1))), whirl(angle(at(i + n - 1)) - angle(at(i + 1)))];
        if (Math.min(t, 2 * Math.PI - t) < 0.02) i = (i + 1) % n;
        else if (Math.abs(t - open) < 0.02) i = (i + n - 1) % n;
        else {
          inward = t < open;
          break;
        }
      }
      if (!inward) continue;
      const p = at(i);
      let [near, k0] = [Infinity, -1];
      for (let k = i + 1; k < i + n - 1; k++) {
        const [a, b] = [at(k), at(k + 1)];
        const [s, e] = [a, b].map((v) => (v[0] - p[0]) * dy - (v[1] - p[1]) * dx) as [number, number];
        if (s * e > 0 && Math.min(Math.abs(s), Math.abs(e)) > tol) continue;
        const u = Math.abs(s - e) > 1e-12 ? Math.max(0, Math.min(1, s / (s - e))) : 0;
        const d = (a[0] + (b[0] - a[0]) * u - p[0]) * dx + (a[1] + (b[1] - a[1]) * u - p[1]) * dy;
        if (d > tol && d < near) [near, k0] = [d, k];
      }
      if (k0 < 0) continue;
      const x: P2 = [p[0] + dx * near, p[1] + dy * near];
      const v = gap(x, at(k0)) <= 2 * tol ? l[k0 % n]!.v : gap(x, at(k0 + 1)) <= 2 * tol ? l[(k0 + 1) % n]!.v : add(x);
      const some = (a: number, b: number): Side[] => Array.from({ length: b - a + 1 }, (_, k) => l[(a + k) % n]!);
      const two = [
        [...some(i, k0).filter((y) => y.v !== v), { v, k: undefined, m: undefined }],
        [{ ...l[(v === l[(k0 + 1) % n]!.v ? k0 + 1 : k0) % n]!, v }, ...some(k0 + 1, i + n - 1).filter((y) => y.v !== v), { v: l[i]!.v, k: undefined, m: undefined }],
      ];
      if (two.every((y) => y.length > 2 && areaOf(y.map((z) => q(z.v))) > 0 && touched(y, q).size)) return two;
    }
    return null;
  };
  while (todo.length) {
    const l = todo.pop()!;
    let two: Side[][] | null = null;
    for (let i = 0; i < l.length && !two; i++) {
      const [x, y] = [l[(i + l.length - 1) % l.length]!.k, l[i]!.k];
      if (x === undefined || y === undefined || x === y || !met.has(x) || !met.has(y) || done.has(l[i]!.v)) continue;
      done.add(l[i]!.v);
      two = cut(l, i);
    }
    if (two) for (const x of two) todo.push(x);
    else out.push(l);
  }
  return out;
}
/** 자르면서 곧은 줄 가운데에 생긴 점은 뺀다(원·호의 토막을 알아보게). keep: 자르기 전부터 있던 점 */
function tidy(l: number[], q: (i: number) => P2, keep: ReadonlySet<number>, tol: number): number[] {
  const out: number[] = [];
  l.forEach((v, k) => {
    if (keep.has(v) || off(q(v), q(out[out.length - 1] ?? l[l.length - 1]!), q(l[(k + 1) % l.length]!)) > tol) out.push(v);
  });
  return out.length > 2 ? out : l;
}
/** 되짚어 오는 변(폭이 wide보다 좁은 뿔)을 뗀다 */
function spiked(loop: readonly number[], q: (i: number) => P2, wide: number): number[] {
  const out: number[] = [];
  /** v에서 되돌아 나오고, 나온 길이 들어간 길에 붙었나 */
  const back = (a: number, v: number, b: number): boolean => {
    const [p, t, r] = [q(a), q(v), q(b)];
    if ((p[0] - t[0]) * (r[0] - t[0]) + (p[1] - t[1]) * (r[1] - t[1]) < 0.7 * gap(p, t) * gap(r, t)) return false;
    return (gap(p, t) < gap(r, t) ? off(p, t, r) : off(r, t, p)) <= wide;
  };
  const trim = (): void => {
    while (out.length > 2 && back(out[out.length - 3]!, out[out.length - 2]!, out[out.length - 1]!)) out.splice(-2, 1);
  };
  for (const v of loop) {
    if (out[out.length - 1] === v) continue;
    out.push(v);
    trim();
  }
  // 처음과 끝이 만나는 데
  for (let go = true; go && out.length > 3; ) {
    const n = out.length;
    go = true;
    if (out[n - 1] === out[0] || back(out[n - 2]!, out[n - 1]!, out[0]!)) out.pop();
    else if (back(out[n - 1]!, out[0]!, out[1]!)) out.shift();
    else go = false;
  }
  return out;
}

/** 변(점 번호 둘씩)의 길이 합 */
const rimOf = (rim: readonly number[], q: (i: number) => P2): number => rim.reduce((s, v, k) => (k % 2 ? s + gap(q(rim[k - 1]!), q(v)) : s), 0);
/** 셈한 수를 다시 셈하지 않는다 */
function cached3<A>(f: (i: number) => A): (i: number) => A {
  const m: A[] = [];
  return (i) => (m[i] ??= f(i));
}

/** 긴 쪽이 가로로 오게 돌린다. 가장 긴 곧은 방향(나란한 변의 합)에 맞추고, 비기면 두른 네모가 작은 쪽 — 놓인 각과 상관없이 같은 치수가 나온다. outer: 바깥 윤곽·관통 구멍의 수 */
export function settle(list: readonly Ring[], outer: number): Ring[] {
  const q = Math.PI / 2;
  const lines = list.slice(0, outer).flatMap(({ parts }) => parts.flatMap(({ a, b, round }) => (round ? [] : [{ l: gap(a, b), t: (((Math.atan2(b[1] - a[1], b[0] - a[0]) % q) + q) % q) }])));
  lines.sort((a, b) => b.l - a.l);
  const apart = (x: number, y: number): number => Math.min(Math.abs(x - y), q - Math.abs(x - y));
  const ways: { t: number; sum: number }[] = [];
  for (const { t } of lines.slice(0, 24)) if (!ways.some((w) => apart(w.t, t) < 2e-3)) ways.push({ t, sum: lines.reduce((s, x) => s + (apart(x.t, t) < 2e-3 ? x.l : 0), 0) });
  const most = ways.reduce((m, w) => Math.max(m, w.sum), 0);
  let best: Ring[] | null = null, least = Infinity;
  for (const w of ways.length ? ways : [{ t: 0, sum: 0 }]) {
    if (w.sum < most * 0.999) continue;
    let r = Math.abs(w.t) < 1e-7 ? [...list] : rotate(list, -w.t);
    const [x0, y0, x1, y1] = reachOf(r.slice(0, outer));
    if (y1 - y0 > (x1 - x0) * (1 + 1e-9)) r = rotate(r, -q);
    if ((x1 - x0) * (y1 - y0) < least * (1 - 1e-6)) [best, least] = [r, (x1 - x0) * (y1 - y0)];
  }
  return best!;
}
/** 돌리기 전 고리와 돌린 고리 → 같은 돌림을 하는 함수 */
function turnOf(from: readonly Ring[], to: readonly Ring[]): (p: P2) => P2 {
  const [a, b] = [from[0]!.parts, to[0]!.parts];
  const pick = (l: readonly Part[]): [P2, P2] => (l.length > 1 ? [l[0]!.a, l[Math.floor(l.length / 2)]!.a] : [l[0]!.round!.c, l[0]!.a]);
  const [[p, q], [r, s]] = [pick(a), pick(b)];
  const t = Math.atan2(s[1] - r[1], s[0] - r[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]);
  const [c, n] = [Math.cos(t), Math.sin(t)];
  return ([x, y]) => [r[0] + (x - p[0]) * c - (y - p[1]) * n, r[1] + (x - p[0]) * n + (y - p[1]) * c];
}

/** 조각을 따라가는 점(호는 잘게) */
export const walk = ({ parts }: Ring): P2[] =>
  parts.flatMap(({ a, round: k }): P2[] => {
    if (!k) return [a];
    const n = Math.max(2, Math.ceil(Math.abs(k.sweep) / 0.1));
    const t = Math.atan2(a[1] - k.c[1], a[0] - k.c[0]);
    return Array.from({ length: n }, (_, i): P2 => [k.c[0] + k.r * Math.cos(t + (k.sweep * i) / n), k.c[1] + k.r * Math.sin(t + (k.sweep * i) / n)]);
  });
/** 574차: 둥근 구멍인가(원으로 적히지 않은 다각형도) */
function roundish(r: Ring, tol: number): boolean {
  if (r.parts.length === 1) return true;
  const l = r.parts.map((p) => p.a);
  if (l.length < 8 || r.parts.some((p) => p.round)) return false;
  const c: P2 = [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length];
  return l.every((p) => Math.abs(gap(p, c) - gap(l[0]!, c)) <= tol);
}
/** 넓이의 가운데와 도는 반지름(돌려도 뒤집어도 그대로다) */
export function weigh(list: readonly Ring[]): { c: P2; spin: number } {
  let [s, x, y, w] = [0, 0, 0, 0];
  const o = list[0]!.parts[0]!.a;
  for (const r of list) {
    const p = walk(r).map(([u, v]): P2 => [u - o[0], v - o[1]]);
    p.forEach((a, k) => {
      const b = p[(k + 1) % p.length]!;
      const d = a[0] * b[1] - a[1] * b[0];
      s += d;
      x += d * (a[0] + b[0]);
      y += d * (a[1] + b[1]);
      w += d * (a[0] * a[0] + a[0] * b[0] + b[0] * b[0] + a[1] * a[1] + a[1] * b[1] + b[1] * b[1]);
    });
  }
  const c: P2 = [x / (3 * s), y / (3 * s)];
  return { c: [c[0] + o[0], c[1] + o[1]], spin: Math.sqrt(Math.max(0, w / (6 * s) - c[0] * c[0] - c[1] * c[1])) };
}
/** 둘레의 가운데(가는 홈처럼 넓이가 거의 없는 고리에서도 흔들리지 않는다) */
export function middle(r: Ring): P2 {
  const p = walk(r);
  let [x, y, l] = [0, 0, 0];
  p.forEach((a, k) => {
    const b = p[(k + 1) % p.length]!;
    const d = gap(a, b);
    x += ((a[0] + b[0]) / 2) * d;
    y += ((a[1] + b[1]) / 2) * d;
    l += d;
  });
  return l ? [x / l, y / l] : p[0]!;
}
/** 꺾은선 고리를 같은 넓이의 타원으로 볼 때의 가운데와, 긴 반지름의 두 끝, 두 반지름 */
function ovalOf(p: readonly P2[]): { c: P2; ends: [P2, P2]; long: number; short: number } {
  const o = p[0]!;
  let [s, x, y, xx, yy, xy] = [0, 0, 0, 0, 0, 0];
  p.forEach((q, i) => {
    const r = p[(i + 1) % p.length]!;
    const [a, b, c, d] = [q[0] - o[0], q[1] - o[1], r[0] - o[0], r[1] - o[1]];
    const w = a * d - c * b;
    s += w / 2;
    x += (w * (a + c)) / 6;
    y += (w * (b + d)) / 6;
    xx += (w * (a * a + a * c + c * c)) / 12;
    yy += (w * (b * b + b * d + d * d)) / 12;
    xy += (w * (2 * a * b + a * d + c * b + 2 * c * d)) / 24;
  });
  const [cx, cy] = [x / s, y / s];
  const [u, v, t] = [xx / s - cx * cx, yy / s - cy * cy, xy / s - cx * cy];
  const [mid, half] = [(u + v) / 2, Math.hypot((u - v) / 2, t)];
  const [long, short] = [2 * Math.sqrt(mid + half), 2 * Math.sqrt(Math.max(0, mid - half))];
  const turn = Math.atan2(2 * t, u - v) / 2;
  const [dx, dy] = [long * Math.cos(turn), long * Math.sin(turn)];
  const c: P2 = [o[0] + cx, o[1] + cy];
  return { c, ends: [[c[0] + dx, c[1] + dy], [c[0] - dx, c[1] - dy]], long, short };
}
/** 고리에서 견줄 자리: 모퉁이, 원(가운데와 반지름), 호(가운뎃점). 곧은 줄에서 none보다 덜 벗어난 점은 뺀다. 꼭짓점이 모두 약하면(원처럼 그린 작은 다각형) 가운데와 크기, 길쭉하면 긴 쪽의 두 끝도 */
export function marksOf(list: readonly Ring[], z: number, up: -1 | 0 | 1, none: number, weak: number): Mark[] {
  const out: Mark[] = [];
  for (const { parts, layer } of list) {
    const kind = up ? 'floor' : layer;
    const first = out.length;
    parts.forEach(({ a, b, round: k }, i) => {
      if (k && Math.abs(k.sweep) > 2 * Math.PI - 1e-6) return void out.push({ p: k.c, z, kind: `${kind} circle`, size: k.r, up, weak: false });
      const before = parts[(i + parts.length - 1) % parts.length]!;
      const bent = k || before.round ? Infinity : off(a, before.a, b);
      if (bent > none) out.push({ p: a, z, kind, size: 0, up, weak: bent <= weak });
      if (!k) return;
      const t = Math.atan2(a[1] - k.c[1], a[0] - k.c[0]) + k.sweep / 2;
      out.push({ p: [k.c[0] + k.r * Math.cos(t), k.c[1] + k.r * Math.sin(t)], z, kind: `${kind} arc`, size: 0, up, weak: false });
    });
    // 579차: 약한 점은 없어도 맞는 것으로 치므로, 그것뿐이면 다른 자리에 있거나 크기가 달라도 같아 보인다
    if (parts.length < 3 || out.slice(first).some((m) => !m.weak)) continue;
    const { c, ends, long, short } = ovalOf(parts.map((x) => x.a));
    if (!Number.isFinite(long)) continue;
    out.push({ p: c, z, kind: `${kind} whole`, size: Math.sqrt(long * short), up, weak: false });
    if (long - short > none) for (const p of ends) out.push({ p, z, kind: `${kind} long`, size: 0, up, weak: long - short <= weak });
  }
  return out;
}

/** 옆면 구멍의 견줄 자리: 입구와 끝. 573차: 뾰족한 끝과, 접시 자리의 입구와 원뿔의 끝 */
export function boreMarks({ a, b, r, z, tip, sink }: Bore): Mark[] {
  const l = gap(a, b);
  const at = (d: number): P2 => [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l];
  const put = (p: P2, kind: string, size: number): Mark => ({ p, z, kind, size, up: 0, weak: false });
  return [put(a, 'bore', r), put(b, 'bore end', r), ...(tip ? [put(at(tip.deep), 'bore tip', r)] : []), ...(sink ? [put(a, 'bore sink', sink.r), put(at(sink.deep), 'bore sink end', r)] : [])];
}
/** 573차: 넓은 면의 원뿔의 견줄 자리: 큰 원과 작은 원(뾰족하면 끝) */
export const coneMarks = ({ up, c, r, r1, z0, z1 }: Cone): Mark[] => {
  const kind = r1 ? 'sink' : 'tip';
  return [{ p: c, z: z0, kind, size: r, up, weak: false }, { p: c, z: z1, kind: `${kind} end`, size: r1, up, weak: false }];
};
/** 573차: 넓은 면의 V홈·주먹장 홈·T홈의 견줄 자리: 입구와 바닥의 모퉁이, T홈은 목의 끝도. T: 판의 두께 */
export function trenchMarks(x: Trench, T: number): Mark[] {
  const put = (deep: number, p: P2, kind: string): Mark => ({ p, z: x.up > 0 ? T - deep : deep, kind: `${x.form} ${kind}`, size: 0, up: x.up, weak: false });
  const at = (deep: number, across: number, kind: string): Mark[] => cornersAt(x, across).map((p) => put(deep, p, kind));
  // 585차: 끝이 둥글거나 다른 홈과 만난 V홈은 끝의 꼴까지
  if (x.ends) return [...veeSpots(x).map(({ p, kind }) => put(0, p, `mouth${kind}`)), ...[x.a, x.b].map((p) => ({ ...put(x.deep, p, 'foot'), size: x.foot }))];
  return [...at(0, x.wide, 'mouth'), ...at(x.deep, x.foot, 'foot'), ...(x.neck === undefined ? [] : at(x.neck, x.foot, 'neck'))];
}
/** 옆면 홈의 견줄 자리: 상자의 여덟 모퉁이. 573차: 단면이 네모가 아니면 입구와 바닥(과 목)의 모퉁이 */
export function slotMarks({ a, b, b1, a1, lo, hi, round, open, tip, corners, form, foot = 0, neck }: Slot): Mark[] {
  if (form) {
    const mid = (lo + hi) / 2;
    const deep = gap(a, a1);
    const put = (d: number, across: number, kind: string): Mark[] => [[a, a1], [b, b1]].flatMap(([p, q]) => [-1, 1].map((s): Mark => ({ p: [p![0] + ((q![0] - p![0]) * d) / deep, p![1] + ((q![1] - p![1]) * d) / deep], z: mid + (s * across) / 2, kind: `slot ${form} ${kind}`, size: 0, up: 0, weak: false })));
    return [...put(0, hi - lo, 'mouth'), ...put(deep, foot, 'foot'), ...(neck === undefined ? [] : put(neck, foot, 'neck'))];
  }
  // 한쪽만 둥근 것(569차 끝, 570차 바닥)은 어느 쪽이 둥근지까지 견준다 — 모퉁이에서는 두른 네모와 트인 두 쪽이 같아도 둥근 쪽이 다를 수 있다
  const curved = round === 'floor' ? [2, 3] : (tip === undefined ? open[0] : tip === 1) ? [1, 2] : [0, 3];
  const kind = (k: number): string => (!round ? (corners ? 'slot corner' : 'slot') : round === true ? 'oblong' : curved.includes(k) ? 'half end' : 'half');
  return [lo, hi].flatMap((z, h) => [a, b, b1, a1].map((p, k): Mark => ({ p, z, kind: kind(k), size: corners ? corners[k === 0 || k === 3 ? (h ? 3 : 0) : h ? 2 : 1]! : 0, up: 0, weak: false })));
}

/** 견줄 자리의 찾아보기: 가까운 칸만 본다 */
export class Spots {
  private readonly cells = new Map<string, Mark[]>();
  readonly strong: Mark[];
  /** 가운데에서 먼 차례 */
  constructor(
    readonly marks: readonly Mark[],
    private readonly tol: number,
  ) {
    this.strong = marks.filter((m) => !m.weak).sort((a, b) => Math.hypot(...b.p) - Math.hypot(...a.p));
    for (const m of marks) {
      const k = this.key(m.kind, Math.floor(m.p[0] / (8 * tol)), Math.floor(m.p[1] / (8 * tol)));
      const l = this.cells.get(k);
      if (l) l.push(m);
      else this.cells.set(k, [m]);
    }
  }
  private key(kind: string, x: number, y: number): string {
    return `${kind}|${x}|${y}`;
  }
  has(p: P2, z: number, kind: string, size: number, up: number): boolean {
    const { tol } = this;
    const c = 8 * tol;
    for (let x = Math.floor((p[0] - tol) / c); x <= Math.floor((p[0] + tol) / c); x++)
      for (let y = Math.floor((p[1] - tol) / c); y <= Math.floor((p[1] + tol) / c); y++)
        for (const m of this.cells.get(this.key(kind, x, y)) ?? []) if (m.up === up && Math.abs(m.z - z) <= tol && Math.abs(m.size - size) <= tol && gap(m.p, p) <= tol) return true;
    return false;
  }
}

/** 뒤집은 것의 자리: x를 뒤집고, 겉면이나 높이가 있는 것은 두께에서 뺀다 */
export const flipped = (m: Mark, T: number): Mark => ({ ...m, p: [-m.p[0], m.p[1]], z: m.up || !/^(OUTLINE|HOLES)/.test(m.kind) ? T - m.z : m.z, up: -m.up as Mark['up'] });
/** b를 (flip이면 뒤집은 다음) 어느 각만큼 돌려 a와 견줄 자리가 모두 맞는 각들. 가운데에 원 하나뿐인 것(둥근 상판)은 어느 각이든 같아 0만 낸다 */
export function* turnsOf(sa: Spots, sb: Spots, T: number, flip: boolean, tol: number): Generator<number> {
  const over = (m: Mark): Mark => (flip ? flipped(m, T) : m);
  const from = sb.strong[0];
  if (!from) return void (yield 0);
  const lead = over(from);
  const r = Math.hypot(...lead.p);
  const fits = (t: number): boolean => {
    const [c, s] = [Math.cos(t), Math.sin(t)];
    for (const x of sb.strong) {
      const m = over(x);
      if (!sa.has([m.p[0] * c - m.p[1] * s, m.p[0] * s + m.p[1] * c], m.z, m.kind, m.size, m.up)) return false;
    }
    for (const x of sa.strong) {
      const m = over({ ...x, p: [x.p[0] * c + x.p[1] * s, -x.p[0] * s + x.p[1] * c] });
      if (!sb.has(m.p, m.z, m.kind, m.size, m.up)) return false;
    }
    return true;
  };
  if (r <= 10 * tol) {
    if (fits(0)) yield 0;
    return;
  }
  for (const m of sa.strong) {
    const x = Math.hypot(...m.p);
    if (x < r - tol) break;
    if (x > r + tol || m.kind !== lead.kind || m.up !== lead.up || Math.abs(m.z - lead.z) > tol || Math.abs(m.size - lead.size) > tol) continue;
    const t = Math.atan2(m.p[1], m.p[0]) - Math.atan2(lead.p[1], lead.p[0]);
    if (fits(t)) yield t;
  }
}
/** 두 판이 돌리거나 뒤집어 포개지나. 치수·부피는 미리 견줬다 */
export function samePlate(a: Plate, b: Plate, sa: Spots, sb: Spots, tol: number): boolean {
  if (a.mats[2] !== b.mats[2] || a.holes !== b.holes || a.cuts.length !== b.cuts.length) return false;
  return [false, true].some((flip) => a.mats[0] === b.mats[flip ? 1 : 0] && a.mats[1] === b.mats[flip ? 0 : 1] && !turnsOf(sa, sb, a.size[2], flip, tol).next().done);
}

/** 579차: 단면이 네모이고 곧은 막대인가(판보다 두껍거나 좁은 것에서만 묻는다) */
export function barLike(p: Pick<Plate, 'size' | 'rings' | 'fill' | 'shorn'>, mm: number): boolean {
  const [L, W, T] = p.size;
  const [thin, wide] = [Math.min(W, T), Math.max(W, T)];
  // 옆에서만 읽힌 넓은 판(쐐기 등)은 각재가 아니다: 어느 쪽에서 읽었든 단면의 비는 판과 가르는 데와 같다
  if (wide >= (thin * mm > THICK_MM ? THICK_WIDE : WIDE) * thin) return false;
  if (wide * mm > BAR_MM + SAME_MM || L < WIDE * wide - SAME_MM / mm || p.fill < 0.5 || p.shorn > SHORN) return false;
  // 길이와 나란한 곧은 옆면이 양쪽에 있나(윤곽은 반시계 방향이라 위쪽 것은 왼쪽으로 간다)
  const run: P2 = [0, 0];
  for (const { a, b, round } of edgesOf(p)) if (!round && Math.abs(b[1] - a[1]) <= TAPER * Math.abs(b[0] - a[0])) run[b[0] < a[0] ? 0 : 1] += Math.abs(b[0] - a[0]);
  return Math.min(run[0], run[1]) >= wide / 2;
}

/** 돌리거나 뒤집어도 그대로인 값 */
export const still = (p: Plate): number[] => [...p.size, p.deep, p.spin, ...p.far];

/** 같은 부품 찾기: 돌려도 그대로인 일곱 값의 칸. same: 치수·자리의 차이(장면 단위) */
export class Alike {
  readonly reps: { p: Plate; spots: Spots }[] = [];
  private readonly cells = new Map<string, number[]>();
  private readonly c: number;
  constructor(readonly same: number) {
    this.c = 16 * same;
  }
  spots(marks: readonly Mark[]): Spots {
    return new Spots(marks, 1.5 * this.same);
  }
  private kind({ mats: [up, down, side], holes, cuts }: Plate): string {
    return `${up < down ? `${up}|${down}` : `${down}|${up}`}|${side}|${holes}|${cuts.length}|`;
  }
  /** 재질과 구멍·홈의 수, 돌려도 그대로인 값이 맞는 것들 */
  near(p: Plate): number[] {
    const { c, same } = this;
    const v = still(p);
    // 칸 끝에 걸친 값은 이웃 칸도 본다(칸이 허용치보다 넉넉해 대개 한 칸)
    let keys: string[] = [this.kind(p)];
    for (const x of v) keys = keys.flatMap((k) => [...new Set([Math.floor((x - same) / c), Math.floor((x + same) / c)])].map((i) => `${k}${i},`));
    return keys.flatMap((k) => this.cells.get(k) ?? []).filter((i) => still(this.reps[i]!.p).every((x, j) => Math.abs(x - v[j]!) <= same));
  }
  /** near 가운데 포개지는 것 */
  fits(i: number, p: Plate, spots: Spots): boolean {
    return samePlate(this.reps[i]!.p, p, this.reps[i]!.spots, spots, 1.5 * this.same);
  }
  add(p: Plate, spots: Spots): number {
    const me = this.reps.push({ p, spots }) - 1;
    push(this.cells, this.kind(p) + still(p).map((x) => `${Math.floor(x / this.c)},`).join(''), me);
    return me;
  }
}
/** 579차: 정사각 단면의 각재를 읽은 두 가지(그 밖은 하나) */
const bothWays = (p: Plate): Plate[] => (p.turn ? [p, { ...p.turn, ...(p.bar ? { bar: true as const } : {}), ...(p.own ? { own: p.own } : {}) }] : [p]);
/**
 * 579차: 정사각 단면의 각재에서 앞면으로 삼을 쪽: 읽지 못한 옆면 구멍이 없고, 끝을 비스듬히 자른 것이 윤곽에 보이고, 자리를 윤곽 그대로 그릴 수 있는 앞뒤의 구멍·홈이 많은 쪽
 */
function faced(p: Plate): Plate {
  const [one, two] = bothWays(p);
  if (!two) return p;
  const value = (x: Plate): number[] => [x.side ? 1 : 0, x.slope ? 1 : 0, x.tilt ? 1 : 0, -(x.holes + x.cuts.length + x.cones.length + x.trenches.length), -x.rings.reduce((n, r) => n + r.parts.length, 0)];
  const [u, v] = [value(one!), value(two)];
  const k = u.findIndex((x, i) => x !== v[i]);
  if (k < 0 || u[k]! < v[k]!) return p;
  const { turn: _, ...rest } = p;
  return { ...two, turn: rest };
}
/** 거울로 본 자리 */
export const mirrored = (marks: readonly Mark[]): Mark[] => marks.map((m) => ({ ...m, p: [-m.p[0], m.p[1]] }));

/** 윤곽의 토막이 어느 변인가: 긴 쪽을 가로로 놓은 윤곽(DXF)에서 본 쪽. 세로 변은 아래 끝에서, 그 밖은 왼쪽 끝에서 잰다(ahead: 그 끝이 토막의 시작) */
function sideOf({ a, b }: Part): { side: PlateBore['side']; len: number; ahead: boolean } {
  const len = gap(a, b);
  const [dx, dy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  // 윤곽은 반시계 방향이라 오른쪽 변은 위로, 위쪽 변은 왼쪽으로 간다
  const side = Math.abs(dx) < 2e-3 ? (dy < 0 ? 0 : 1) : Math.abs(dy) < 2e-3 ? (dx < 0 ? 2 : 3) : 4;
  return { side, len, ahead: side < 2 ? dy > 0 : dx > 0 };
}
export const edgesOf = (p: Pick<Plate, 'rings'>): Part[] => p.rings.find((r) => r.layer === 'OUTLINE')!.parts;
/** 옆면 구멍을 글로 적을 값(mm)으로 */
export function boreRows(p: Pick<Plate, 'rings' | 'bores' | 'size'>, mm: number): PlateBore[] {
  const parts = edgesOf(p);
  const n = (v: number): number => Number((v * mm).toFixed(3));
  // 위에서 본 네모의 차례는 drawn과 같다(윤곽 · 구멍 · 홈). 577차
  let loop = p.rings.length;
  return p.bores
    .filter((x) => !x.again)
    .map((x): PlateBore => {
      const { side, len, ahead } = sideOf(parts[x.part]!);
      return { on: [x.part, gap(x.a, x.b) ? loop++ : -1], side, edge: n(len), at: n(gap(x.a, parts[x.part]![ahead ? 'a' : 'b'])), z: n(p.size[2] - x.z), d: n(2 * x.r), depth: n(gap(x.a, x.b)), ...(x.through ? { through: true } : {}), ...(x.joined ? { joined: true } : {}), ...(x.tip ? { tip: { depth: n(x.tip.deep), angle: Math.round(x.tip.angle) } } : {}), ...(x.sink ? { sink: { d: n(2 * x.sink.r), angle: Math.round(x.sink.angle) } } : {}) };
    })
    .sort((a, b) => a.side - b.side || a.edge - b.edge || tied(a, b) || a.d - b.d || a.depth - b.depth || (a.tip?.depth ?? 0) - (b.tip?.depth ?? 0) || (a.sink?.d ?? 0) - (b.sink?.d ?? 0) || a.z - b.z || a.at - b.at);
}
/** 573차: 홈의 단면을 글로 적을 값(mm)으로 */
export function shapeRow({ form, foot, neck }: Shape, wide: number, deep: number, mm: number): PlateShape {
  const n = (v: number): number => Number((v * mm).toFixed(3));
  return { form, foot: n(foot), ...(neck === undefined ? {} : { neck: n(neck) }), ...(form === 'vee' ? { angle: Math.round(angleOf((wide - foot) / 2, deep)) } : {}) };
}
/** 585차: 접는 선으로 볼, V홈 아래에 남은 가장 두꺼운 살(mm) */
const FOLD_MM = 2;
/** 585차: 판을 가로질러 얇게 남긴 V홈이면 남은 두께(재단한 뒤 접는다) */
const foldOf = (x: Trench, T: number, mm: number): number | null => (x.form === 'vee' && x.across && (T - x.deep) * mm <= FOLD_MM + LEVEL_MM / 2 ? T - x.deep : null);
/** 573차: 넓은 면의 홈의 단면을 글로 적을 값(mm)으로. 585차: 둥글거나 만난 끝의 수와, 접는 선이면 남은 두께까지 */
export function trenchShape(x: Trench, T: number, mm: number): PlateShape {
  const count = (f: 'round' | 'met'): 0 | 1 | 2 => (x.ends?.filter((e) => e[f]).length ?? 0) as 0 | 1 | 2;
  const [round, met, fold] = [count('round'), count('met'), foldOf(x, T, mm)];
  return { ...shapeRow(x, x.wide, x.deep, mm), ...(round ? { round } : {}), ...(met ? { met } : {}), ...(fold === null ? {} : { fold: Number((fold * mm).toFixed(3)) }) };
}
type Carved = Pick<Plate, 'cones' | 'trenches' | 'size' | 'rings' | 'bores' | 'slots' | 'cuts'>;
/** 573차: 넓은 면의 원뿔과 V홈 등을 글로 적을 값(mm)으로: 갈래마다, 앞면의 것부터 */
export const carveRows = (p: Carved, mm: number): PlateCarve[] => seated(p, mm).map((x) => x.row);
/** 588차: carveRows의 것마다, 그 입구가 그 줄의 shapes의 몇째 고리인가와, 다른 홈과 만나거나 끝이 둥근 홈이면 중심선의 두 끝(mm, 윤곽의 왼쪽 아래에서). 가공 도면이 자리를 적는다 */
export function carveSeats(p: Carved, mm: number): NonNullable<PlateRow['seats']> {
  const [x0, y0] = reachOf(p.rings);
  const n = (v: number): number => Number((v * mm).toFixed(3));
  return seated(p, mm).map(({ seat, run }) => {
    if (!run?.ends) return [seat];
    // 둥근 끝은 그 끝까지(veeLong과 같은 자)
    const l = gap(run.a, run.b);
    const [dx, dy] = [((run.b[0] - run.a[0]) / l) * (run.wide / 2), ((run.b[1] - run.a[1]) / l) * (run.wide / 2)];
    const [far, near] = [run.ends[1].round ? 1 : 0, run.ends[0].round ? 1 : 0];
    return [seat, n(run.a[0] - near * dx - x0), n(run.a[1] - near * dy - y0), n(run.b[0] + far * dx - x0), n(run.b[1] + far * dy - y0)];
  });
}
function seated({ cones, trenches, size: [, , T], rings, bores, slots, cuts }: Carved, mm: number): { row: PlateCarve; seat: number; run?: Trench }[] {
  // 위에서 본 고리의 차례는 drawn과 같다(윤곽 · 구멍 · 홈, 옆면의 것, 원뿔, V홈 등). 끝이 뾰족한 구멍의 곧은 벽은 홈의 고리에 있다
  let loop = rings.length + bores.filter((x) => !x.again && gap(x.a, x.b)).length + slots.length;
  const stood = new Map(cuts.flatMap((x, k) => (x.cone === undefined ? [] : [[x.cone, rings.length - cuts.length + k] as const])));
  const n = (v: number): number => Number((v * mm).toFixed(3));
  const kinds = ['tip', 'sink', 'groove'];
  const value = (x: PlateCarve): number[] => [kinds.indexOf(x.kind), x.back ? 1 : 0, x.d ?? 0, x.hole ?? 0, x.len ?? 0, x.wide ?? 0, x.from ?? 0, x.depth, x.tip ?? 0];
  return [
    ...cones.map(({ up, r, r1, z0, z1, angle }, k): { row: PlateCarve; seat: number } => {
      const [from, to] = up > 0 ? [T - z0, T - z1] : [z0, z1];
      const back = up < 0 ? { back: true as const } : {};
      const seat = stood.get(k) ?? loop++;
      return { seat, row: r1 ? { kind: 'sink', ...back, depth: n(to), ...(n(from) ? { from: n(from) } : {}), d: n(2 * r), hole: n(2 * r1), angle: Math.round(angle) } : { kind: 'tip', ...back, depth: n(from), d: n(2 * r), tip: n(to), angle: Math.round(angle) } };
    }),
    ...trenches.map((x): { row: PlateCarve; seat: number; run: Trench } => {
      const shape = trenchShape(x, T, mm);
      const seat = loop;
      loop += shape.fold === undefined ? 1 : 2;
      return { seat, run: x, row: { kind: 'groove', ...(x.up < 0 ? { back: true } : {}), depth: n(x.deep), len: n(veeLong(x)), wide: n(x.wide), shape, ...(x.ends || shape.fold !== undefined ? { on: seat } : {}) } };
    }),
  ].sort((a, b) => value(a.row).reduce((d, v, k) => d || v - value(b.row)[k]!, 0));
}
/** 570차: 이어진 것은 뒤에, 그 가운데서는 얕은 것(바깥 겹)부터 */
const tied = (a: PlateBore | PlateSlot, b: PlateBore | PlateSlot): number => (a.joined ? 1 : 0) - (b.joined ? 1 : 0) || (a.joined ? a.depth - b.depth : 0);
/** 566차: 옆면 홈을 글로 적을 값(mm)으로. 자리는 재는 끝에서 홈까지, 높이는 앞면에서 홈까지다 */
export function slotRows(p: Pick<Plate, 'rings' | 'slots' | 'size'> & { bores?: readonly Bore[] }, mm: number): PlateSlot[] {
  const parts = edgesOf(p);
  const n = (v: number): number => Number((v * mm).toFixed(3));
  const first = p.rings.length + (p.bores ?? []).filter((x) => !x.again && gap(x.a, x.b)).length;
  return p.slots
    .map(({ a, b, b1, lo, hi, part, open, through, round, tip, corners, joined, form, foot, neck }, k): PlateSlot => {
      const corner = cornerOf({ corners });
      const shape = shapeOf({ form, foot, neck });
      const { side, len, ahead } = sideOf(parts[part]!);
      const [near, far] = ahead ? open : [open[1], open[0]];
      const free = ((near ? 1 : 0) + (far ? 2 : 0)) as 0 | 1 | 2 | 3;
      const at = near ? 0 : ahead ? gap(a, parts[part]!.a) : gap(b, parts[part]!.b);
      return { on: [part, first + k], side, edge: n(len), at: n(at), len: n(gap(a, b)), wide: n(hi - lo), depth: n(gap(b, b1)), z: n(p.size[2] - hi), ...(free ? { open: free } : {}), ...(through ? { through: true } : {}), ...(round ? { round } : {}), ...(tip === undefined ? {} : { tip: (tip === 0) === ahead ? 1 : 2 }), ...(corner ? { corner: { ...corner, r: n(corner.r) } } : {}), ...(joined ? { joined } : {}), ...(shape ? { shape: shapeRow(shape, hi - lo, gap(b, b1), mm) } : {}) };
    })
    .sort((a, b) => a.side - b.side || a.edge - b.edge || tied(a, b) || a.len - b.len || a.wide - b.wide || (a.corner?.r ?? 0) - (b.corner?.r ?? 0) || a.depth - b.depth || a.z - b.z || a.at - b.at);
}

/** 부품의 이름: 제 이름이 없으면 그것 하나만 감싼 바깥 그룹의 이름. 그룹에 넣지 않은 것은 나무의 그 줄 이름(앱 글) */
function nameOf(t: TreeView | null, node: number): string {
  if (!t || node < 0) return LOOSE;
  for (let k = node; ; k = t.parent[k]!) {
    if (t.names[k] || t.kind[k] === 1) return nodeName(t, k);
    const p = t.parent[k]!;
    if (p < 0 || t.childCount[p] !== 1 || t.faces[p]) return nodeName(t, node);
  }
}
/** 면들 → 강조할 삼각형 구간(그물 차례·첫 삼각형·삼각형 수를 이어 적은 것) */
function bitOf(faces: Faces, node: number, own: readonly number[]): PlateBit {
  const out: number[] = [];
  for (const f of own) {
    const [item, start, count] = [faces.item[f]!, faces.start[f]!, faces.count[f]!];
    const k = out.length - 3;
    if (k >= 0 && out[k] === item && out[k + 1]! + out[k + 2]! === start) out[k + 2]! += count;
    else out.push(item, start, count);
  }
  return { node, tris: Uint32Array.from(out) };
}
/** 많은 차례로 한 번씩 */
const tally = (l: readonly string[]): string[] => {
  const n = new Map<string, number>();
  for (const s of l) n.set(s, (n.get(s) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([s]) => s);
};

export interface PlateSheet {
  list: PlateList;
  /** 줄과 같은 차례의 윤곽과 옆면 구멍·홈(장면 단위) */
  rings: Ring[][];
  bores: Bore[][];
  slots: Slot[][];
  cones: Cone[][];
  trenches: Trench[][];
  /** 571차: 줄마다 놓인 판 하나하나 — 줄의 nodes 다음에 bits의 차례 */
  pieces: Plate[][];
  /** 572차(versus.ts): 줄마다의 본(크기·구멍을 적은 것), 재질 번호의 이름, 같은 것으로 본 차이(장면 단위) */
  reps: Plate[];
  paints: string[];
  same: number;
  /** 578차(mates.ts): 장면의 면들. 장면을 놓아야 하면(두 판 견주기) 지운다 */
  faces?: Faces;
}

/** 범위(scope)의 판 부품. 그룹이 너무 많아 나무가 없거나 구간을 버렸으면 null. 그룹이 하나도 없어 나무가 없는 것은 모두 그룹에 넣지 않은 면이다 */
export function scenePlates(scene: Scene3d, scope: MeshScope): PlateSheet | null {
  const t = runTree(scene);
  if (!t && (readTree(scene) || (scene.meta as { outlineSkipped?: number } | undefined)?.outlineSkipped)) return null;
  const mm = mmPerSceneUnit(scene.units);
  const faces = new Faces(scene);
  const own = [...pieces(scene, t, scope.parts)].filter(([item]) => item < scene.meshes.length);
  /** 노드마다 좌표의 어림(그물의 원점에서 먼 만큼 — 네 칸. 584차: 워커가 64비트로 읽은 장면이면 없는 것과 같다). 멀리 놓인 것 하나 때문에 다른 부품의 허용치가 커지지 않게 노드마다 */
  const noise = new Map<number, number>();
  const index = readFaceIndex(scene);
  for (const [item, list] of own) {
    // 카메라를 보는 것(나무·사람)과 그림은 부품이 아니다
    if (scene.meshes[item]!.billboard) continue;
    const runs = index.faceRuns[item];
    let k = 0;
    for (const { node, start, count } of list) {
      if (t?.kind[node] === 2) continue;
      const end = Math.min(start + count, triangleCount(scene.meshes[item]!));
      while (runs && k + 1 < runs.length && runs[k + 1]! <= start) k++;
      for (let i = start; i < end; k++) {
        const to = runs ? Math.min(runs[k + 1] ?? end, end) : i + 1;
        const { positions: P, indices: I } = scene.meshes[item]!;
        const step = stepOf(P) / 4;
        let far = noise.get(node) ?? 0;
        for (let j = 3 * i; j < 3 * to; j++) for (let c = 0; c < 3; c++) far = Math.max(far, Math.abs(P[3 * (I ? I[j]! : j) + c]!) * step);
        noise.set(node, far);
        faces.add(item, i, to - i, node);
        i = to;
        if (i >= end) break;
      }
    }
  }
  const paint = materialsOf(scene);
  const board = new Board(faces, linesOf(scene, new Set(faces.byNode.keys())), noise, paint, !!scope.plates?.guess);
  const found: Plate[] = [];
  const other = new Map<PlateWhy, { node: number; own?: readonly number[] }[]>();
  const no = (why: PlateWhy, x: { node: number; own?: readonly number[] }): void => {
    const l = other.get(why);
    if (l) l.push(x);
    else other.set(why, [x]);
  };
  const barred = (p: Plate): void => void (barLike(p, mm) ? bars.push({ ...linked(p, mm), ...(p.turn ? { turn: linked(p.turn, mm) } : {}), bar: true }) : no('block', p));
  const stock: number[] = [];
  const sticks: Plate[] = [];
  const bars: Plate[] = [];
  for (const node of [...faces.byNode.keys()].sort((a, b) => a - b))
    for (const { own, made: p } of board.of(node)) {
      if (typeof p === 'string') {
        no(p, { node, own });
        continue;
      }
      const [, W, T] = p.size;
      if (T > W + SAME_MM / mm || (T * mm > THICK_MM && W < THICK_WIDE * T)) barred(p);
      else if (W < WIDE * T) sticks.push(p);
      else {
        found.push(p);
        stock.push(T);
      }
    }
  // 폭이 두께에 가까운 막대는 같은 두께의 판이 있을 때만 판이다(18 mm 판에서 켠 18 × 18 쫄대). 579차: 그 밖의 다리·가로대는 각재다
  stock.sort((a, b) => a - b);
  const same = [...found, ...sticks].reduce((m, p) => Math.max(m, noise.get(p.node)!), SAME_MM / mm);
  for (const p of sticks) {
    let [lo, hi] = [0, stock.length];
    while (lo < hi) {
      const k = (lo + hi) >> 1;
      if (stock[k]! < p.size[2] - same) lo = k + 1;
      else hi = k;
    }
    if (lo < stock.length && stock[lo]! <= p.size[2] + same) found.push(p);
    else barred(p);
  }

  // 같은 부품끼리: 돌려도 그대로인 일곱 값의 칸
  const groups: { rep: Plate; all: Plate[]; twin?: number }[] = [];
  /** 한 무리(판, 각재)를 묶는다. 두 무리는 서로 섞이지 않는다 */
  const gather = (list: readonly Plate[], same: number): void => {
    const kinds = new Alike(same);
    const first = groups.length;
    for (const one of [...list].sort((a, b) => a.node - b.node)) {
      // 579차: 정사각 단면은 이웃한 옆면을 앞면으로 삼아 읽은 것도. 묶이면 본과 같은 쪽에서 읽은 것을 둔다
      const ways = bothWays(one).map((p) => ({ p, spots: kinds.spots(p.marks), near: kinds.near(p) }));
      const hit = ways.flatMap(({ p, spots, near }) => near.filter((i) => kinds.fits(i, p, spots)).slice(0, 1).map((i) => ({ i, p })))[0];
      if (hit) {
        groups[first + hit.i]!.all.push(hit.p);
        continue;
      }
      // 거울로만 맞는 것(왼쪽·오른쪽 옆판): 따로 두되 서로를 가리킨다
      const twin = ways.flatMap(({ p, near }) => {
        const over = kinds.spots(mirrored(p.marks));
        return near.filter((i) => kinds.fits(i, p, over)).slice(0, 1);
      })[0];
      const me = first + kinds.add(one, ways[0]!.spots);
      groups.push({ rep: one, all: [one], ...(twin === undefined ? {} : { twin: first + twin }) });
      if (twin !== undefined) groups[first + twin]!.twin = me;
    }
  };
  gather(found, same);
  gather(bars.map(faced), bars.reduce((m, p) => Math.max(m, noise.get(p.node)!), same));
  // 두꺼운 판부터, 같은 두께는 재질끼리 큰 것부터
  const mats = (s: string): string[] => [...new Set(s.split(/[,/]/).map(Number))].filter(Boolean).map((i) => paint.names[i]!);
  const rough = (a: number, b: number): number => (Math.abs(a - b) <= same ? 0 : b - a);
  /** 통째로 부품인 노드와, 노드의 일부인 부품 */
  const places = (l: readonly { node: number; own?: readonly number[] }[]): { nodes: number[]; bits?: PlateBit[] } => {
    const bits = l.flatMap((x) => (x.own ? [bitOf(faces, x.node, x.own)] : []));
    return { nodes: l.flatMap((x) => (x.own ? [] : [x.node])), ...(bits.length ? { bits } : {}) };
  };
  const rows = groups.map(({ rep, all: found }, me): { row: PlateRow; rep: Plate; me: number; all: Plate[] } => {
    const face = mats(`${rep.mats[0]},${rep.mats[1]}`);
    const all = [...found.filter((p) => !p.own), ...found.filter((p) => p.own)];
    const called = all.map((p) => nameOf(t, p.node));
    const names = tally(called);
    return {
      rep,
      me,
      all,
      row: {
        ...(rep.bar ? { bar: true as const } : {}),
        names,
        ...(names.length > 1 ? { who: called.map((s) => names.indexOf(s)) } : {}),
        count: all.length,
        size: rep.size.map((x) => Number((x * mm).toFixed(3))) as V3,
        mats: face,
        edges: mats(rep.mats[2]).filter((m) => !face.includes(m)),
        // 579차: 각재에는 엣지 테이프를 붙이지 않는다(옆면의 재질은 이름으로만)
        ...(!rep.bar && (rep.rims.length || rep.inner.length || all.some((p) => p.rims.length)) ? { rims: rimRows(rep, all, paint.names, mm) } : {}),
        tags: tally(all.flatMap((p) => (!t || p.node < 0 ? [] : [nodeTag(t, p.node)]))),
        ...places(all),
        holes: rep.holes,
        depths: rep.depths,
        ...(rep.bores.length ? { bores: boreRows(rep, mm) } : {}),
        ...(rep.slots.length ? { slots: slotRows(rep, mm) } : {}),
        ...(rep.cones.length || rep.trenches.length ? { carves: carveRows(rep, mm) } : {}),
        ...(rep.side ? { side: true, ...(rep.hidden ? { hidden: true } : {}) } : {}),
        ...((rep.bar ? rep.nicked : rep.slope) ? { slope: true } : {}),
        ...(rep.tilt ? { tilt: true } : {}),
        ...(rep.cavity ? { cavity: true } : {}),
      },
    };
  });
  const matKey = (r: PlateRow): string => r.mats.join('/');
  // 579차: 각재는 모든 판의 뒤에(판의 번호가 달라지지 않는다)
  rows.sort((a, b) => Number(!!a.rep.bar) - Number(!!b.rep.bar) || rough(a.rep.size[2], b.rep.size[2]) || (matKey(a.row) < matKey(b.row) ? -1 : matKey(a.row) > matKey(b.row) ? 1 : 0) || rough(a.rep.size[0], b.rep.size[0]) || rough(a.rep.size[1], b.rep.size[1]) || a.rep.node - b.rep.node);
  const place = new Map(rows.map((r, i) => [r.me, i]));
  for (const { row, me } of rows) if (groups[me]!.twin !== undefined) row.twin = place.get(groups[me]!.twin!)!;
  return {
    rings: rows.map((r) => r.rep.rings),
    bores: rows.map((r) => r.rep.bores),
    slots: rows.map((r) => r.rep.slots),
    cones: rows.map((r) => r.rep.cones),
    trenches: rows.map((r) => r.rep.trenches),
    pieces: rows.map((r) => r.all),
    reps: rows.map((r) => r.rep),
    paints: paint.names,
    same,
    faces,
    list: {
      rows: rows.map((r) => r.row),
      other: [...other].sort((a, b) => b[1].length - a[1].length).map(([why, l]) => ({ why, count: l.length, ...places(l) })),
      rough: rows.reduce((s, r) => s + r.rep.rough, 0),
      guessed: rows.reduce((s, r) => s + r.rep.guessed, 0),
      size: [0, 0],
      unit: fileUnit(mm).unit,
    },
  };
}

/** 부품 하나의 윤곽과 옆면 구멍·홈: 두른 네모의 왼쪽 아래를 (left, base)에 둔다(파일 단위) */
function drawn({ list, rings, bores, slots, cones, trenches, reps }: PlateSheet, i: number, [x0, y0]: readonly number[], [left, base]: P2, mm: number): PlateLoop[] {
  const { unit, scale, fine } = fileUnit(mm);
  const to = (p: P2): P2 => [(p[0] - x0!) * scale + left, (p[1] - y0!) * scale + base];
  const out: PlateLoop[] = [];
  for (const { parts, layer } of rings[i]!) {
    const segs = segsOf(parts, to, scale, fine);
    if (segs.length) out.push({ segs, layer });
  }
  // 옆면 구멍: 위에서 본 네모(폭이 지름, 길이가 깊이). 자르는 선이 아니라 따로 두고, 도면층 이름에 앞면에서 가운데까지를 붙인다
  // 573차: 접시 자리의 벌어진 입구와 뾰족한 끝도 위에서 본 모양 그대로
  for (const { a, b, r, z, again, tip, sink } of bores[i]!) {
    const l = gap(a, b);
    if (again || !l) continue;
    const [dx, dy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const at = (d: number, w: number): P2 => [a[0] + dx * d - dy * w, a[1] + dy * d + dx * w];
    const half: P2[] = [...(sink ? [[0, sink.r], [sink.deep, r]] as P2[] : [[0, r]] as P2[]), [l, r]];
    const box = [...half.map(([d, w]) => at(d, -w)), ...(tip ? [at(tip.deep, 0)] : []), ...half.reverse().map(([d, w]) => at(d, w))];
    const deep = (list.rows[i]!.size[2] / mm - z) * scale;
    out.push({ segs: segsOf(box.map((p, k) => ({ a: p, b: box[(k + 1) % box.length]! })), to, scale, fine), layer: `SIDE_${depthName(deep, unit)}`, deep });
  }
  // 옆면 홈: 위에서 본 네모(변을 따라간 길이와 깊이). 폭은 두께 방향이라 보이지 않으므로 도면층 이름에 앞면에서 홈까지와 함께 붙인다
  for (const { a, b, b1, a1, lo, hi, round, form, corners } of slots[i]!) {
    const box = [a, b, b1, a1];
    const own = cornerOf({ corners });
    const corner = own && { ...own, r: own.r * scale };
    const [deep, tall] = [(list.rows[i]!.size[2] / mm - hi) * scale, (hi - lo) * scale];
    out.push({ segs: segsOf(box.map((p, k) => ({ a: p, b: box[(k + 1) % 4]! })), to, scale, fine), layer: slotLayer(deep, tall, unit, round, form, corner), deep, tall, ...(round ? { round } : {}), ...(form ? { form } : {}), ...(corner ? { corner } : {}) });
  }
  // 573차: 넓은 면의 접시 자리와 V홈 등의 입구(끝이 뾰족한 구멍의 곧은 벽은 rings에 있고, 벽이 없는 것만 여기서)
  const T = list.rows[i]!.size[2] / mm;
  const below = (z: number, up: number): number => (up > 0 ? T - z : z) * scale;
  const stood = new Set(reps[i]!.cuts.map((x) => x.cone));
  cones[i]!.forEach(({ up, c, r, r1, z0, z1, angle }, k) => {
    const layer = r1 ? carveLayer('sink', below(z1, up), angle, up < 0, unit) : carveLayer('tip', below(z0, up), below(z1, up), up < 0, unit);
    if (!stood.has(k)) out.push({ segs: segsOf([{ a: c, b: c, round: { c, r, sweep: 2 * Math.PI } }], to, scale, fine), layer });
  });
  for (const x of trenches[i]!) {
    const angle = angleOf((x.wide - x.foot) / 2, x.deep);
    out.push({ segs: segsOf(veeRim(x), to, scale, fine), layer: carveLayer(x.form, x.deep * scale, x.form === 'vee' ? angle : x.foot * scale, x.up < 0, unit) });
    // 585차: 접는 선은 V홈의 가운데 줄로도 — 재단한 뒤 접는 자리이고 날이 지나가는 길이다
    if (foldOf(x, T, mm) !== null) out.push({ segs: segsOf([{ a: x.a, b: x.b }], to, scale, fine), layer: foldLayer(x.deep * scale, angle, x.up < 0, unit) });
  }
  return out;
}
/** 565차: 줄마다의 윤곽을 저마다 (0, 0)에서(파일 단위) — 재단 배치가 화면 쪽에서 원판에 옮겨 놓는다 */
export function plateShapes(sheet: PlateSheet, mm: number): PlateLoop[][] {
  return sheet.rings.map((r, i) => drawn(sheet, i, reachOf(r), [0, 0], mm));
}

/**
 * 부품마다 하나씩 줄지어 놓는다(재료를 아끼는 배치가 아니다 — platelay.ts). 글은 부품 아래에 번호·이름과 개수·두께. label: 「{0}개 · 두께 {1}」을, loose: 그룹에 넣지 않은 것의 이름을, bar(579차): 각재의 「{0}개 · 단면 {1}」을 화면 언어로
 */
export function plateSheet(sheet: PlateSheet, mm: number, label: string, loose = LOOSE, bar = BAR_LABEL): { loops: DxfLoop[]; texts: DxfText[]; size: P2 } {
  const { unit, scale, fine } = fileUnit(mm);
  const boxes = sheet.rings.map((r) => reachOf(r));
  const { spots, texts, size } = layPlates(boxes.map(([x0, y0, x1, y1]): P2 => [(x1 - x0) * scale, (y1 - y0) * scale]), plateNames(sheet.list.rows, unit, label, loose, bar), unit, fine);
  const loops: DxfLoop[] = [];
  boxes.forEach((box, i) => {
    for (const l of drawn(sheet, i, box, spots[i]!, mm)) loops.push(l);
  });
  return { loops, texts, size };
}
