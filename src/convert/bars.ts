/**
 * 579차: 각재(plates.ts — 단면이 네모이고 곧은 막대)의 가공을 어느 면의 어디인지 적는다. 순수
 *
 * - 면은 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 여섯이다: 앞면 · 뒷면 · 위쪽 면 · 아래쪽 면 · 왼쪽 끝 · 오른쪽 끝. 판은 앞뒤의 구멍을 윤곽 그림으로만 보이고 옆면만 적지만,
 *   각재는 네 면이 같은 폭이라 넷 모두에 같은 말로 적는다
 * - 자리는 언제나 부재의 가장 바깥에서 잰다: 길이는 왼쪽 끝에서, 앞면·뒷면과 두 끝의 높이는 아래쪽 면에서, 위쪽·아래쪽 면과 두 끝의 두께 쪽은 앞면에서. 끝에 장부가 있으면 장부의 끝부터다
 *   (옆면 구멍의 PlateBore.at은 그 구멍이 난 변의 끝에서 잰 것이라, 어깨가 있는 각재에서는 줄자로 잰 값과 다르다)
 * - 구멍은 가운데까지, 네모난 홈은 가까운 벽까지. 끝까지 트인 홈은 그 끝부터의 길이로
 * - 윤곽에 드러난 따냄도 홈이다: 위쪽·아래쪽 면을 앞뒤로 끝까지 가로지른 홈(반턱 등)은 윤곽이 파인 것으로 읽히므로 윤곽의 바깥 네모에서 벗어난 데를 찾아 적는다
 * - 장부: 한쪽 끝에서 마주 보는 두 면(앞·뒤 또는 위·아래)이 같은 길이만큼 깎였으면 남은 살을 장부로 적는다. 한쪽만 깎인 것(반턱)과 두 어깨의 길이가 다른 것은 깎인 데마다 홈으로 적는다
 * - 끝을 비스듬히 자른 것(연귀·가새)은 직각에서 벗어난 각으로. 윤곽에 보이는 것과 두께 쪽으로 기운 것을 저마다
 * - 그 밖의 윤곽(가늘어지는 다리, 둥글린 끝, 사선 따냄)은 수로 적지 않고 윤곽을 보라고 알린다
 */
import type { PlateBarWork, PlateMiters } from '../app/protocol';
import type { P2 } from './dxf';
import { roundRing } from './mates';
import { cornered } from './bores';
import type { Trench } from './carves';
import { gap, type Part, reachOf, type Ring } from './outline';
import { edgesOf, middle, type Plate, shapeRow, trenchShape } from './plates';
import { lengthOf } from './rims';
import { cornerOf, shapeOf } from './slots';
import { veeLong, veeMid } from './vees';

type Face = PlateBarWork['face'];
/** 나란하다고 볼 기울기 */
const FLAT = 2e-3;
/** 뚫린 것의 두 끝이 똑같이 들어갔다고 볼 차이(mm) */
const SAME_MM = 0.15;
/** 윤곽이 바깥 네모에서 벗어난 데 하나 */
interface Notch {
  /** 위쪽·아래쪽 면을 가로지른 홈(두 끝이 막힘), 왼쪽 끝·오른쪽 끝의 턱 */
  side: 2 | 3;
  end: 0 | 1 | null;
  from: number;
  to: number;
  deep: number;
}

/**
 * 뚫린 것은 마주 보는 두 면 어느 쪽에서 적어도 같은 것이라 적는 면을 하나로 정한다: 바깥에서 덜 들어간 쪽, 같으면 앞쪽 면 · 위쪽 면 · 왼쪽 끝.
 * 한쪽에만 있는 접시 자리나 네모나지 않은 단면은 그 면 그대로 둔다. size: mm
 */
function settled(w: PlateBarWork, [L, W, T]: readonly number[]): PlateBarWork {
  const { face, through, sunk = 0, depth = 0, sink, shape, ...rest } = w;
  if (!through || face > 5 || sink || shape) return w;
  const far = (face < 2 ? L! : face < 4 ? W! : T!) - depth - sunk;
  const [even, less] = [Math.abs(far - sunk) <= SAME_MM, far < sunk];
  if (even ? face % 2 === 0 : !less) return w;
  const own = even ? sunk : far;
  return { ...rest, face: (face % 2 ? face - 1 : face + 1) as Face, depth, through, ...(own > SAME_MM ? { sunk: Number(own.toFixed(3)) } : {}) };
}
/** 580차(ends.ts): 가공에 적지 않는 것 — 네모도 원도 아닌 구멍의 고리와 넓은 면의 V홈 등, 네모가 아닌 윤곽의 토막들, 곧은 변이 바깥 네모에 닿지 않는 윤곽. tenons: 두 어깨를 장부로 묶나 */
export interface BarSeen {
  rings: Map<PlateBarWork, Ring | Trench>;
  bent: Part[][];
  loose: boolean;
  tenons: boolean;
}
/** 각재 하나의 가공들: 앞면부터 면의 차례로 */
export function barWorks(p: Plate, mm: number, seen?: BarSeen): PlateBarWork[] {
  const n = (v: number): number => Number((v * mm).toFixed(3));
  const near = Math.max(4 * p.tol, 0.05 / mm);
  const like = (a: number, b: number): boolean => Math.abs(a - b) <= near;
  const [x0, y0, x1, y1] = reachOf(p.rings.filter((r) => r.layer === 'OUTLINE'));
  const [L, W, T] = p.size;
  const out: PlateBarWork[] = [];
  /** 앞면·뒷면이나 위쪽·아래쪽 면의 네모난 홈: 길이는 부재를 따라 */
  const slot = (face: Face, from: number, to: number, at: number, wide: number, depth: number, more: Partial<PlateBarWork> = {}): PlateBarWork => {
    const open = ((like(from, 0) ? 1 : 0) + (like(to, L) ? 2 : 0)) as 0 | 1 | 2 | 3;
    const across = face > 3 ? W : T;
    return { face, kind: 'slot', len: n(to - from), wide: n(wide), depth: n(depth), at: [n(open & 1 ? 0 : from), n(like(at, 0) ? 0 : at)], ...(open ? { open } : {}), ...(like(at, 0) && like(at + wide, across) ? { full: true } : {}), ...more };
  };

  // ── 윤곽: 바깥 네모의 변 위에 있지 않은 토막들이 이어진 데
  const parts = edgesOf(p);
  const on = ({ a, b, round }: Part): boolean => !round && ([[0, x0], [0, x1], [1, y0], [1, y1]] as const).some(([k, v]) => like(a[k], v) && like(b[k], v));
  const flat = parts.map(on);
  const first = flat.indexOf(true);
  const notches: Notch[] = [];
  const cuts: [end: 0 | 1, angle: number, short: 2 | 3][] = [];
  let odd = first < 0;
  if (seen) seen.loose = odd;
  const strange = (chain: Part[]): void => {
    odd = true;
    seen?.bent.push(chain);
  };
  for (let k = 0; first >= 0 && k < parts.length; k++) {
    const i = (first + k) % parts.length;
    if (flat[i]) continue;
    const chain: Part[] = [];
    while (!flat[(first + k) % parts.length]) chain.push(parts[(first + k++) % parts.length]!);
    const [s, e] = [chain[0]!.a, chain[chain.length - 1]!.b];
    if (chain.some((x) => x.round)) {
      strange(chain);
      continue;
    }
    const runs = chain.map(({ a, b }): 'x' | 'y' | null => (Math.abs(b[1] - a[1]) <= FLAT * gap(a, b) ? 'x' : Math.abs(b[0] - a[0]) <= FLAT * gap(a, b) ? 'y' : null)).join('');
    const top = like(s[1], y1) && (like(e[1], y1) || runs === 'yx');
    // 윤곽은 반시계 방향이다: 위쪽 변은 왼쪽으로, 아래쪽 변은 오른쪽으로 간다
    if (runs === 'yxy' && like(s[1], e[1]) && (like(s[1], y1) || like(s[1], y0))) {
      const [from, to] = [Math.min(s[0], e[0]) - x0, Math.max(s[0], e[0]) - x0];
      notches.push({ side: top ? 2 : 3, end: null, from, to, deep: Math.abs(chain[0]!.b[1] - s[1]) });
    } else if (runs === 'yx' || runs === 'xy') {
      // 위쪽 면에서 왼쪽 끝으로(yx), 왼쪽 끝에서 아래쪽 면으로(xy), 아래쪽 면에서 오른쪽 끝으로(yx), 오른쪽 끝에서 위쪽 면으로(xy)
      const [face, end] = runs === 'yx' ? [s, e] : [e, s];
      const [side, left] = [like(face[1], y1) ? 2 : 3, like(end[0], x0)] as const;
      notches.push({ side, end: left ? 0 : 1, from: left ? 0 : face[0] - x0, to: left ? face[0] - x0 : L, deep: Math.abs(face[1] - end[1]) });
    } else if (runs === 'xyx' && like(s[0], e[0]) && (like(s[0], x0) || like(s[0], x1))) {
      // 끝을 앞뒤로 가른 홈(가름 장부의 암놈)
      const wide = Math.abs(s[1] - e[1]);
      out.push({ face: like(s[0], x0) ? 0 : 1, kind: 'slot', len: n(wide), wide: n(T), depth: n(Math.abs(chain[0]!.b[0] - s[0])), at: [n(Math.min(s[1], e[1]) - y0), 0], full: true });
    } else if (chain.length === 1 && like(Math.abs(s[1] - e[1]), W)) cuts.push([s[1] > e[1] ? 0 : 1, Math.atan2(Math.abs(s[0] - e[0]), W), s[0] > e[0] ? 2 : 3]);
    else strange(chain);
  }

  // ── 앞면·뒷면의 고리
  const holes = p.rings.length - p.cuts.length;
  const cheeks: { face: 4 | 5; w: PlateBarWork; box: [number, number, number, number]; deep: number }[] = [];
  p.rings.forEach((r, i) => {
    if (r.layer === 'OUTLINE') return;
    const cut = p.cuts[i - holes];
    // 586차: 비스듬한 벽의 크기를 읽지 못했으면 바닥의 크기로 적지 않는다(더 있다고만)
    if (cut?.own || cut?.skew) return;
    const cone = cut?.cone === undefined ? undefined : p.cones[cut.cone]!;
    const deepOf = (z: number): number => (cut && cut.up < 0 ? z : T - z);
    const face: Face = cut && cut.up < 0 ? 5 : 4;
    const deep = cut ? deepOf(cut.z) : T;
    const more = cut ? (cut.joined ? { joined: true as const } : {}) : { through: true as const, ...(p.crossed?.has(r) ? { joined: true as const } : {}) };
    const c = middle(r);
    const at: P2 = [c[0] - x0, c[1] - y0];
    const x = roundRing(r, mm, p.tol);
    const [a, b, c1, d] = reachOf([r]);
    if (x && !x.half) return void out.push({ face, kind: 'hole', d: n(2 * x.r), depth: n(deep), at: [n(at[0]), n(at[1])], ...more, ...(cone ? { tip: { depth: n(deepOf(cone.z1)), angle: Math.round(cone.angle) } } : {}) });
    const box = x ? null : cornered(r.parts, near);
    const corner = box && cornerOf({ corners: box.r });
    const way = x?.way;
    // 비스듬히 놓인 긴 구멍과 네모가 아닌 것은 감싸는 네모와 그 가운데로
    if (x ? !way || Math.min(Math.abs(way[0]), Math.abs(way[1])) > FLAT : !box) {
      const w: PlateBarWork = { face, kind: 'odd', len: n(c1 - a), wide: n(d - b), depth: n(deep), at: [n((a + c1) / 2 - x0), n((b + d) / 2 - y0)], ...more };
      seen?.rings.set(w, r);
      return void out.push(w);
    }
    const w = slot(face, a - x0, c1 - x0, b - y0, d - b, deep, { ...more, ...(x ? { round: true as const } : corner ? { corner: { ...corner, r: n(corner.r) } } : {}) });
    out.push(w);
    if (cut && box && !corner) cheeks.push({ face: face as 4 | 5, w, box: [a - x0, b - y0, c1 - x0, d - y0], deep });
  });

  // ── 두 끝의 장부
  const used = new Set<unknown>();
  for (const end of [0, 1] as const) {
    const reach = (from: number, to: number): number | null => (end ? (like(to, L) && from > near ? L - from : null) : like(from, 0) && L - to > near ? to : null);
    const flats = cheeks.flatMap((x) => { const long = reach(x.box[0], x.box[2]); return long === null ? [] : [{ ...x, long, key: x.w as unknown }]; });
    const steps = notches.flatMap((x) => (x.end === end ? [{ ...x, long: x.to - x.from, key: x as unknown }] : []));
    const pick = (long: number): boolean => {
      const [front, back] = ([4, 5] as const).map((f) => flats.filter((x) => x.face === f && like(x.long, long)));
      const [up, down] = ([2, 3] as const).map((f) => steps.filter((x) => x.side === f && like(x.long, long)));
      if ([front, back, up, down].some((l) => l!.length > 1)) return false;
      const [a, b, c, d] = [front![0], back![0], up![0], down![0]];
      if (!(a && b) && !(c && d)) return false;
      const [lo, hi] = [d?.deep ?? 0, W - (c?.deep ?? 0)];
      const [under, over] = [b?.deep ?? 0, T - (a?.deep ?? 0)];
      if ([a, b].some((x) => x && !(like(x.box[1], lo) && like(x.box[3], hi))) || hi - lo <= near || over - under <= near) return false;
      for (const x of [a, b, c, d]) if (x) used.add(x.key);
      out.push({ face: end, kind: 'tenon', len: n(long), wide: n(hi - lo), thick: n(over - under), at: [n(lo), n(T - over)] });
      return true;
    };
    if (seen?.tenons !== false) [...flats, ...steps].some((x) => pick(x.long));
  }
  for (const x of notches) if (!used.has(x)) out.push(slot(x.side, x.from, x.to, 0, T, x.deep));

  // ── 접시 자리와 곧은 데가 없는 원뿔, V홈 등
  const drills = new Set(p.cuts.flatMap((x) => x.cone ?? []));
  p.cones.forEach((x, i) => {
    if (drills.has(i)) return;
    const [from, deep] = x.up > 0 ? [T - x.z0, T - x.z1] : [x.z0, x.z1];
    const at: P2 = [n(x.c[0] - x0), n(x.c[1] - y0)];
    const face = x.up > 0 ? 4 : 5;
    out.push(x.r1 ? { face, kind: 'sink', d: n(2 * x.r), hole: n(2 * x.r1), depth: n(deep), ...(n(from) ? { from: n(from) } : {}), angle: Math.round(x.angle), at } : { face, kind: 'hole', d: n(2 * x.r), depth: 0, tip: { depth: n(deep), angle: Math.round(x.angle) }, at });
  });
  for (const x of p.trenches) {
    const w: PlateBarWork = { face: x.up > 0 ? 4 : 5, kind: 'groove', len: n(veeLong(x)), wide: n(x.wide), depth: n(x.deep), shape: trenchShape(x, T, mm), at: [n(veeMid(x)[0] - x0), n(veeMid(x)[1] - y0)] };
    seen?.rings.set(w, x);
    out.push(w);
  }

  // ── 윤곽의 옆면: 그 면의 바깥에서 얼마나 들어간 데(어깨·따낸 자리의 바닥)에 났는지도
  const faceOf = (part: number): { face: Face; sunk: number } => {
    const { a, b } = parts[part]!;
    const l = gap(a, b);
    const [dx, dy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const face: Face = Math.abs(dx) < FLAT ? (dy < 0 ? 0 : 1) : Math.abs(dy) < FLAT ? (dx < 0 ? 2 : 3) : 6;
    const sunk = face === 0 ? a[0] - x0 : face === 1 ? x1 - a[0] : face === 2 ? y1 - a[1] : face === 3 ? a[1] - y0 : 0;
    return { face, sunk: sunk > near ? n(sunk) : 0 };
  };
  /** 면을 따라간 자리: 두 끝은 아래쪽 면에서, 그 밖은 왼쪽 끝에서 */
  const along = (face: Face, q: P2): number => (face < 2 ? q[1] - y0 : q[0] - x0);
  for (const x of p.bores) {
    if (x.again) continue;
    const { face, sunk } = faceOf(x.part);
    out.push({
      face, kind: 'hole', d: n(2 * x.r), depth: n(gap(x.a, x.b)), at: [n(along(face, x.a)), n(T - x.z)],
      ...(sunk ? { sunk } : {}), ...(x.through ? { through: true } : {}), ...(x.joined ? { joined: true } : {}),
      ...(x.tip ? { tip: { depth: n(x.tip.deep), angle: Math.round(x.tip.angle) } } : {}), ...(x.sink ? { sink: { d: n(2 * x.sink.r), angle: Math.round(x.sink.angle) } } : {}),
    });
  }
  for (const x of p.slots) {
    const { face, sunk } = faceOf(x.part);
    const [u, v] = [along(face, x.a), along(face, x.b)];
    const [from, to] = [Math.min(u, v), Math.max(u, v)];
    const [shape, corners] = [shapeOf(x), cornerOf(x)];
    // 반지름이 폭의 절반이면 모퉁이가 아니라 두 끝이 둥근 홈이다(두께 쪽으로 선 도미노 자리)
    const ended = corners && !corners.some && like(2 * corners.r, Math.min(to - from, x.hi - x.lo));
    const corner = ended ? null : corners;
    const own = { ...(sunk ? { sunk } : {}), ...(x.through ? { through: true as const } : {}), ...(x.joined ? { joined: true as const } : {}), ...(x.round ? { round: x.round } : ended ? { round: true as const } : {}), ...(corner ? { corner: { ...corner, r: n(corner.r) } } : {}), ...(shape ? { shape: shapeRow(shape, x.hi - x.lo, gap(x.b, x.b1), mm) } : {}) };
    // 한쪽만 둥근 홈의 둥근 끝: tip이 없으면 트이지 않은 쪽
    const tip = x.round === 'end' ? { tipped: ((x.tip ?? (x.open[0] ? 1 : 0)) === 0) === u < v ? (1 as const) : (2 as const) } : {};
    const len = gap(x.a, x.b);
    if (face > 1 && face < 4) out.push(slot(face, from, to, T - x.hi, x.hi - x.lo, gap(x.b, x.b1), { ...own, ...tip }));
    else out.push({ face, ...(face < 2 && like(len, W) ? { open: 3 as const } : {}), ...(face < 2 && like(x.hi - x.lo, T) ? { full: true as const } : {}), kind: 'slot', len: n(len), wide: n(x.hi - x.lo), depth: n(gap(x.b, x.b1)), at: [n(like(from, 0) ? 0 : from), n(like(T - x.hi, 0) ? 0 : T - x.hi)], ...own, ...tip });
  }

  for (const [end, angle, short] of cuts) out.push({ face: end, kind: 'miter', angle: degrees(angle), short, at: [0, 0] });
  p.lean?.forEach((angle, end) => {
    if (angle) out.push({ face: end as 0 | 1, kind: 'miter', angle: degrees(Math.abs(angle)), short: angle > 0 ? 4 : 5, at: [0, 0] });
  });
  if (odd) out.push({ face: 4, kind: 'shape', at: [0, 0] });
  const rank: Readonly<Record<Face, number>> = { 4: 0, 5: 1, 2: 2, 3: 3, 0: 4, 1: 5, 6: 6 };
  const kinds: PlateBarWork['kind'][] = ['tenon', 'miter', 'hole', 'sink', 'slot', 'groove', 'odd', 'shape'];
  return out
    .filter((w) => !used.has(w))
    .map((w) => settled(w, p.size.map((v) => v * mm)))
    .sort((a, b) => (a.kind === 'shape' ? 1 : 0) - (b.kind === 'shape' ? 1 : 0) || rank[a.face] - rank[b.face] || kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || (a.d ?? 0) - (b.d ?? 0) || (a.len ?? 0) - (b.len ?? 0) || a.at[1] - b.at[1] || a.at[0] - b.at[0]);
}
/**
 * 581차: 비스듬히 자른 두 끝과, 원재에서 뒤집거나 돌려 놓아도 되는지 모르는 까닭. 곧게만 잘랐으면 undefined
 *
 * - 뒤집어 놓으면 원재의 다른 면이 부재의 앞면이 된다. 네 옆면의 재질이 같으면 어느 면이 와도 같은 부재이고, 다르면 한쪽만 칠하거나 붙인 원재일 수 있다
 * - 구멍과 멈춘 홈은 자른 뒤에 내므로 상관없다. 두 끝까지 이어지는 홈과 턱(액자 몰딩), 길이를 따라 깎은 모서리는 원재에 미리 내 둔 것일 수 있다
 */
export function barMiters(p: Plate, mm: number, works: readonly PlateBarWork[]): PlateMiters | undefined {
  const cuts = works.filter((w) => w.kind === 'miter');
  if (!cuts.length) return undefined;
  const [L, W, T] = p.size;
  const near = Math.max(4 * p.tol, 0.05 / mm);
  const parts = edgesOf(p);
  /** 폭을 끝에서 끝까지 가로지르는 토막(두 끝) */
  const across = parts.map(({ a, b, round }) => !round && Math.abs(Math.abs(a[1] - b[1]) - W) <= near);
  const lean = (end: number): number => parts.reduce((m, { a, b }, i) => (across[i] && a[1] > b[1] === !end ? Math.abs(a[0] - b[0]) : m), 0);
  const ends = [0, 1].map((end) => cuts.filter((w) => w.face === end).map(({ short }) => ({ short: short!, by: Number((mm * (short! < 4 ? lean(end) : T * Math.tan(Math.abs(p.lean![end]!)))).toFixed(3)) }))) as PlateMiters['ends'];
  const [from, to] = [0, 1].map((end) => (end ? L * mm : 0) + (end ? -1 : 1) * ends[end]!.reduce((m, x) => Math.max(m, x.by), 0)) as [number, number];
  /** 두 끝까지 이어지나: 비스듬한 끝에서는 가장 짧은 데까지만 닿아도 */
  const runs = (w: PlateBarWork): boolean => {
    if (w.face < 2 || (w.kind !== 'slot' && w.kind !== 'groove' && w.kind !== 'odd')) return false;
    const [at, len] = [w.kind === 'slot' ? w.at[0] : w.at[0] - w.len! / 2, w.len!];
    return at <= from + 0.5 && at + len >= to - 0.5;
  };
  // 네 옆면의 재질: 끝의 면은 보지 않는다
  const [front, back, side] = p.mats;
  const paint = Number(front);
  const alike = front === back && !front.includes(',') && (side === front || parts.every((x, i) => across[i] || !p.rims.some((r) => r.part === i && r.mat !== paint) && (!paint || p.rims.reduce((n, r) => n + (r.part === i ? Math.abs(r.to - r.from) : 0), 0) >= lengthOf(x) - near)));
  const fixed = !alike ? 'sides' : works.some(runs) || p.nicked || p.side || p.tilt || p.cavity ? 'run' : ends.some((l) => l.length > 1) ? 'both' : undefined;
  return { ends, ...(fixed ? { fixed } : {}) };
}
/**
 * 두 판 견주기(versus.ts)용: 각재를 상자째 돌려 놓았을 때의 가공들. ends: 두 끝을 바꿔(앞면은 그대로), flip: 길이를 축으로 앞뒤를 뒤집어(두 끝은 그대로). size: mm
 */
export function spun(works: readonly PlateBarWork[], [L, W, T]: readonly number[], ends: boolean, flip: boolean): PlateBarWork[] {
  const round = (v: number): number => Number(v.toFixed(3));
  return works.map((w): PlateBarWork => {
    const { at: [a, b], len = 0, wide = 0, thick = 0, kind, face, open, tipped } = w;
    // 네모난 홈과 장부는 가까운 옆까지의 자리라, 뒤집으면 제 크기만큼 더 뺀다
    const [slot, tenon, end] = [kind === 'slot', kind === 'tenon', face < 2];
    const [along, across] = [end ? W! : L!, end || face === 2 || face === 3 ? T! : W!];
    const [own, thin] = tenon ? [wide, thick] : slot ? [len, wide] : [0, 0];
    // 첫째 자리는 두 끝을 바꾸면 뒤집힌다. 두 끝의 것은 높이라 둘 다에서
    const first = end ? ends !== flip : ends;
    // 둘째 자리: 앞뒤 면은 높이(ends나 flip에서), 그 밖은 앞면에서의 거리(flip에서만)
    const second = face > 3 && face < 6 ? ends !== flip : flip;
    const seen = (f: 2 | 3 | 4 | 5): 2 | 3 | 4 | 5 => (f < 4 ? (ends !== flip ? ((5 - f) as 2 | 3) : f) : flip ? ((9 - f) as 4 | 5) : f);
    const swap = (x: 1 | 2 | 3): 1 | 2 | 3 => (first && x < 3 ? ((3 - x) as 1 | 2) : x);
    return settled({
      ...w,
      face: end ? (ends ? ((1 - face) as 0 | 1) : face) : face < 6 ? seen(face as 2 | 3 | 4 | 5) : face,
      ...(w.short ? { short: seen(w.short) } : {}),
      at: kind === 'miter' || kind === 'shape' ? w.at : [round(first ? along - own - a : a), round(second ? across - thin - b : b)],
      ...(open ? { open: swap(open) } : {}),
      ...(tipped ? { tipped: swap(tipped) as 1 | 2 } : {}),
    }, [L!, W!, T!]);
  });
}
/** 579차: 정사각 단면의 각재는 어느 옆면을 앞으로 삼을지가 가공에 따라 갈리므로 두 읽기로 본다 */
export const readings = (p: Plate): Plate[] => (p.bar && p.turn ? [p, { ...p.turn, bar: true }] : [p]);
/** 594차: 각재를 상자째 돌려 놓을 수 있는 자세마다의 가공(정사각 단면이면 두 읽기에서) */
export const barWays = (p: Plate, mm: number): PlateBarWork[][] =>
  readings(p).flatMap((q) => {
    const works = barWorks(q, mm);
    return [false, true].flatMap((ends) => [false, true].map((flip) => spun(works, p.size.map((v) => v * mm), ends, flip)));
  });
/** 라디안 → 도(소수 한 자리) */
const degrees = (a: number): number => Math.round((a * 1800) / Math.PI) / 10;
