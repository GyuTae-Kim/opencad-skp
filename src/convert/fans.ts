/**
 * 635차: 면의 둘레와 구멍 → 어느 프로그램이 읽어도 같은 모양이 되는 고리들(순수 셈). COLLADA의 면을 적는 dae.ts가 쓴다.
 *
 * COLLADA에는 구멍을 적는 자리(polygons의 ph · h)가 있지만 그것을 말없이 버리는 읽기가 있고, 둘레 하나짜리(p)도 첫 꼭짓점에서 부채꼴로 나눠 오목한 데와 구멍을 덮어 버리는 읽기가 있다.
 * 둘 다 macOS의 SceneKit으로 열어 보고 쟀다: ph로 적은 상판은 윗면과 밑면이 없고, ㄷ자 면은 넓이 72가 86 ~ 100으로 그려진다. SketchUp의 가져오기가 어떻게 읽는지는 도움말에 없다.
 * 그래서 고리마다 (1) 구멍이 없고 (2) 같은 점을 두 번 지나지 않고 (3) 첫 꼭짓점에서 모든 변이 바로 보이게 적는다.
 *
 * - 점을 만들지 않는다: 나눈 금은 그 면의 꼭짓점끼리만 잇는다. 금의 끝이 이웃 면의 변 가운데에 놓이면 입체가 닫히지 않는다
 * - 적게 나눈다: 한 꼭짓점에서 다 보이면(네모, ㄱ자) 그 꼭짓점에서 시작하는 고리 하나다. 아니면 면의 세모를 한 꼭짓점에 모인 것끼리, 가장 많이 모인 데부터 묶는다
 * - 꼭짓점이 제 변에 붙지 않게, 납작한 세모는 대각선을 바꾼 다음 묶는다
 * - 일의 양: 면의 꼭짓점의 수(다 보이는 꼭짓점을 찾을 때는 수의 제곱까지. 첫 오목한 데에서 멈춘다)와, 세모의 수 × 그 로그
 */
import type { P2 } from './dxf';
import { areaOf, onEdges } from './outline';

type At = (i: number) => P2;
type Ring = readonly number[];

/** 첫 꼭짓점에서 모든 변이 바로 보이게 돌려 적은 고리. 그런 꼭짓점이 없거나 같은 점을 두 번 지나면 null */
export function fanned(loop: Ring, at: At): number[] | null {
  const n = loop.length;
  if (new Set(loop).size !== n) return null;
  const p = loop.map(at);
  const slack = 1e-7 * Math.abs(areaOf(p));
  const seen = (s: number): boolean => { for (let k = 1; k + 1 < n; k++) if (areaOf([p[s]!, p[(s + k) % n]!, p[(s + k + 1) % n]!]) < 0 - slack) return false; return true; };
  for (let s = 0; s < n; s++) if (seen(s)) return [...loop.slice(s), ...loop.slice(0, s)];
  return null;
}

/** 방향이 있는 변의 열쇠 */
const edge = (a: number, b: number): number => a * 0x4000000 + b;
type Tri = [number, number, number];
/** 세모의 가장 낮은 높이. 거꾸로 감겼으면 음수다 */
const height = ([a, b, c]: Tri, at: At): number => {
  const [p, q, r] = [at(a), at(b), at(c)];
  return (2 * areaOf([p, q, r])) / (Math.max(Math.hypot(p[0] - q[0], p[1] - q[1]), Math.hypot(q[0] - r[0], q[1] - r[1]), Math.hypot(r[0] - p[0], r[1] - p[1])) || 1);
};
/** 점 b에서 a와 c를 본 각의 [사인, 코사인]에 비기는 값 */
const spread = (a: P2, b: P2, c: P2): P2 => [Math.abs((a[0] - b[0]) * (c[1] - b[1]) - (a[1] - b[1]) * (c[0] - b[0])), (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])];
/**
 * 납작한 세모(높이가 flat보다 낮은 것)를 없앤다. 면을 나눈 세모에는 구멍들의 귀가 한 줄로 늘어선 데에 이런 것이 있고, 그대로 적으면 꼭짓점이 제 변에 붙은 조각이 된다(SketchUp은 0.0254 mm 안을 한 점으로 본다).
 * 변의 맞은편 두 각의 합이 180°를 넘으면 그 네모의 다른 대각선으로 바꾼다(들로네의 바꾸기 — 가장 작은 각이 커지기만 하므로 끝난다. 계산 끝자리의 몫으로 수를 막아 둔다).
 * 바꿀수록 한 꼭짓점에 모인 세모가 줄어 조각이 늘므로 셋으로 나눠 한다: 납작한 것의 변만, 바꾼 네모의 둘레까지, 그래도 남으면 면의 변을 모두
 */
function plump(t: Tri[], at: At, flat: number): void {
  const low = (x: Tri): boolean => height(x, at) < flat;
  if (!t.some(low)) return;
  const sides = ([a, b, c]: Tri): [number, number][] => [[a, b], [b, c], [c, a]];
  const over = new Map<number, number>();
  const seat = (k: number): void => { for (const [a, b] of sides(t[k]!)) over.set(edge(a, b), k); };
  t.forEach((_, k) => seat(k));
  const third = (k: number, a: number, c: number): number => t[k]!.find((v) => v !== a && v !== c)!;
  for (const reach of ['flat', 'around', 'all'] as const) {
    const todo = (reach === 'all' ? t : t.filter(low)).flatMap(sides);
    if (!t.some(low)) return;
    let left = 50 * t.length;
    for (let now = todo.pop(); now && left > 0; now = todo.pop()) {
      // 세모 (a, b, c)와 (a, c, d)가 변 ac를 사이에 두었다
      const [c, a] = now;
      const [m, n] = [over.get(edge(c, a)), over.get(edge(a, c))];
      if (m === undefined || n === undefined || m === n) continue;
      const [b, d] = [third(m, a, c), third(n, a, c)];
      if (b === d) continue;
      const [p, q, r, s] = [at(a), at(b), at(c), at(d)];
      const [[s0, c0], [s1, c1]] = [spread(p, q, r), spread(r, s, p)];
      const pair: [Tri, Tri] = [[a, b, d], [b, c, d]];
      if (s0 * c1 + c0 * s1 > -1e-9 * Math.hypot(s0, c0) * Math.hypot(s1, c1) || pair.some((x) => !(height(x, at) > 0))) continue;
      left--;
      over.delete(edge(c, a));
      over.delete(edge(a, c));
      [t[m], t[n]] = pair;
      seat(m);
      seat(n);
      for (const x of pair) if (reach !== 'flat' || low(x)) for (const e of sides(x)) todo.push(e);
    }
  }
}

/** 면의 고리들(안쪽을 왼쪽에 두고 돎)과 세모들(점 셋씩) → 부채꼴마다의 고리. tol: 이보다 가까우면 변 위의 점이다 */
export function fansOf(loops: readonly Ring[], tri: Ring, at: At, tol: number): number[][] {
  const all: Tri[] = [];
  for (let k = 0; k < tri.length; k += 3) {
    const [a, b, c] = [tri[k]!, tri[k + 1]!, tri[k + 2]!];
    if (a !== b && b !== c && c !== a) all.push(areaOf([at(a), at(b), at(c)]) < 0 ? [a, c, b] : [a, b, c]);
  }
  const sides = (l: Ring): [number, number][] => l.map((a, k) => [a, l[(k + 1) % l.length]!]);
  /** 세모를 나눈 셈이 곧은 줄 위의 점을 건너뛰었으면 그 변에 든 점들: 이웃한 세모의 변과도 둘레와도 맞지 않는 변만 본다 */
  const midsOf = (l: readonly Tri[]): ((a: number, b: number) => readonly number[]) => {
    const known = new Set<number>();
    for (const r of loops) r.forEach((a, k) => known.add(edge(r[(k + 1) % r.length]!, a)));
    for (const [a, b, c] of l) known.add(edge(a, b)).add(edge(b, c)).add(edge(c, a));
    const odd = l.flatMap(([a, b, c]) => ([[a, b], [b, c], [c, a]] as [number, number][]).filter(([i, j]) => !known.has(edge(j, i))));
    const seek = odd.length ? onEdges([...odd, ...loops.flatMap(sides)], at, tol) : null;
    const mids = new Map(seek ? odd.map(([a, b]) => [edge(a, b), seek(a, b)] as const) : []);
    return (a, b) => (mids.size && mids.get(edge(a, b))) || [];
  };
  // 638차: 건너뛴 점에서 세모를 먼저 나눈다. 넓은 세모의 뾰족한 귀 곁에 그런 점이 있으면 꼭짓점이 제 변에 붙는데, 나누어야 그 납작한 몫이 보여 대각선을 바꾼다
  const skipped = midsOf(all);
  const split = ([a, b, c]: Tri): Tri[] => {
    for (const [p, q, r] of [[a, b, c], [b, c, a], [c, a, b]] as Tri[]) {
      const m = skipped(p, q);
      if (m.length) return [p, ...m].flatMap((v, k) => split([v, m[k] ?? q, r]));
    }
    return [[a, b, c]];
  };
  const whole = all.flatMap(split);
  plump(whole, at, 4 * tol);
  // 그래도 폭이 없는 세모는 뺀다. 그래서 다시 맞지 않게 된 변에는 그 점을 넣어 적는다
  const solid = whole.filter((x) => height(x, at) > tol / 2);
  const on = midsOf(solid);
  /** 꼭짓점 → 그것이 든 세모들 */
  const round = new Map<number, number[]>();
  solid.forEach((l, k) => { for (const v of l) { const had = round.get(v); if (had) had.push(k); else round.set(v, [k]); } });
  const done = new Uint8Array(solid.length);
  /** v에 모인 남은 세모들 가운데 변을 맞대고 이어진 가장 긴 줄 */
  const longest = (v: number): number[] => {
    const from = new Map<number, number>();
    const ends = new Set<number>();
    const turn = (k: number): [number, number] => { const l = solid[k]!; const i = l.indexOf(v); return [l[(i + 1) % 3]!, l[(i + 2) % 3]!]; };
    for (const k of round.get(v)!) if (!done[k]) { const [a, b] = turn(k); from.set(a, k); if (!on(b, v).length) ends.add(b); }
    let best: number[] = [];
    for (const [a, first] of from) {
      if (ends.has(a)) continue;
      const run = [first];
      for (let k: number | undefined = first; k !== undefined;) { const b: number = turn(k)[1]; k = ends.has(b) ? from.get(b) : undefined; if (k !== undefined) run.push(k); }
      if (run.length > best.length) best = run;
    }
    return best;
  };
  const out: number[][] = [];
  // 많이 모인 데부터. 줄의 길이는 줄기만 하므로, 꺼낸 것이 그사이 짧아졌으면 제자리에 다시 넣는다
  const shelf: number[][] = [];
  const keep = (v: number, n: number): void => { (shelf[n] ??= []).push(v); };
  for (const [v] of round) keep(v, longest(v).length);
  for (let n = shelf.length - 1; n > 0; n--) for (const v of shelf[n] ?? []) {
    const run = longest(v);
    if (!run.length) continue;
    if (run.length < n) { keep(v, run.length); continue; }
    for (const k of run) done[k] = 1;
    const rim = run.flatMap((k, j) => { const l = solid[k]!; const i = l.indexOf(v); const [a, b] = [l[(i + 1) % 3]!, l[(i + 2) % 3]!]; return [...(j ? [] : [...on(v, a), a]), ...on(a, b), b]; });
    out.push([v, ...rim, ...on(rim.at(-1)!, v)]);
    const rest = longest(v).length;
    if (rest) keep(v, rest);
  }
  return out;
}
