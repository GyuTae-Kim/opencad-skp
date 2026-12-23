/** 573차: 네모난 장부와 장부 구멍이 만나는 두 판을 mm로 짓고, 답은 넣은 수로만 셈하는 도우미(시험 전용 — 앱의 셈을 쓰지 않는다). 쓰는 시험: convert/tenons573 */
import type { PlateJoin } from '../src/app/protocol';
import { moved } from './mateents';
import { carved, type Bite } from './plateents';
import type { Ents, V } from './twowriters';

type P3 = readonly [number, number, number];
/** 두 판: 「가」에 구멍이나 홈, 「나」에 장부 */
export interface TenonCase {
  parts: [name: string, ents: Ents, at: number[]][];
  /** 장부의 폭·두께, 들어간 깊이, 여유(트였거나 뚫렸으면 null), 뜬 거리, 겹친 폭·두께. null: 끼운 것으로 적지 않는다 */
  want: { size: [number, number]; long: number; room: (number | null)[]; up: number; over: [number, number] } | null;
  tags: string[];
}
export interface TenonSpec {
  /** 구멍이 난 곳: 넓은 면의 막힌 구멍 · 뚫린 구멍, 옆면의 구멍, 끝에서 끝까지 난 홈, 한쪽 끝이 막힌 홈 */
  at: 'face' | 'through' | 'edge' | 'groove' | 'stopped';
  /** 구멍의 폭·두께·깊이(뚫린 것의 깊이는 판의 두께). 홈의 폭은 쓰지 않는다 */
  hole: P3;
  /** 장부의 폭·두께·어깨까지의 길이 */
  tenon: P3;
  /** 두 쪽의 어깨(0이면 없다) */
  step: readonly [number, number];
  /** 폭·두께 쪽으로 치우친 거리와, 어깨가 뜬 거리 */
  by?: readonly [number, number];
  up?: number;
  /** 구멍이 판의 결을 가로질러 놓인다 */
  turned?: boolean;
  /** 장부의 끝을 깎는다 */
  blunt?: number;
}
const [W, D, T] = [500, 90, 36];
/** 온 모형의 자세: 돌림(아홉 수)과 옮김 */
export function tenonParts({ at, hole: [w, t, deep], tenon: [a, b, long], step: [sa, sb], by: [da, db] = [0, 0], up = 0, turned = false, blunt = 0 }: TenonSpec, pose: readonly number[], digits?: number): TenonCase['parts'] {
  const far = at === 'through' ? T : deep;
  // 구멍: 입구의 가운데와, 폭·두께·밖을 보는 쪽(판의 좌표)
  const across = turned || at === 'groove' || at === 'stopped';
  const [lw, lt] = at === 'groove' ? [D, t] : at === 'stopped' ? [D - 20, t] : [w, t];
  const bite: Bite = at === 'edge' ? [250 - w / 2, 0, 18 - t / 2, 250 + w / 2, far, 18 + t / 2]
    : across ? [250 - lt / 2, at === 'groove' || at === 'stopped' ? 0 : 45 - lw / 2, T - far, 250 + lt / 2, at === 'groove' || at === 'stopped' ? lw : 45 + lw / 2, T]
    : [250 - lw / 2, 45 - lt / 2, T - far, 250 + lw / 2, 45 + lt / 2, T];
  const c: V = at === 'edge' ? [250, 0, 18] : [250, at === 'stopped' ? lw - w / 2 : 45, T];
  const [u, v, n]: V[] = at === 'edge' ? [[1, 0, 0], [0, 0, -1], [0, -1, 0]] : across ? [[0, 1, 0], [-1, 0, 0], [0, 0, 1]] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // 장부: 길이 300의 판의 끝에서 long만큼 나온다. 판의 좌표는 (끝에서의 거리, 폭, 두께)
  const [bw, bt] = [a + 2 * sa, b + 2 * sb];
  const cuts: Bite[] = [...(sa ? [[300, 0, 0, 300 + long, sa, bt], [300, sa + a, 0, 300 + long, bw, bt]] as Bite[] : []), ...(sb ? [[300, sa, 0, 300 + long, sa + a, sb], [300, sa, sb + b, 300 + long, sa + a, bt]] as Bite[] : [])];
  const shaped = carved([300 + long, bw, bt], cuts, digits === undefined || blunt ? {} : { digits });
  const tail = blunt ? moved(shaped, ([x, y, z]) => (Math.abs(x - 300 - long) < 1e-6 ? [x, y + (y > bw / 2 ? -blunt : blunt), z + (z > bt / 2 ? -blunt : blunt)] : [x, y, z])) : shaped;
  // 장부의 (x, y, z) → 판의 좌표: 가운데 + 밖 × (long + up − (x − 300)) … 입구에서 파고든 쪽이 −n
  const rows = [0, 1, 2].map((k) => [-n![k]!, u![k]!, v![k]!, c[k]! + n![k]! * (300 + up) + u![k]! * (da - bw / 2) + v![k]! * (db - bt / 2)]);
  const m = (r: number[][]): number[] => [...r.flatMap((x) => x.slice(0, 3)), ...r.map((x) => x[3]! / 25.4), 1];
  const world = [0, 1, 2].map((k) => [...pose.slice(3 * k, 3 * k + 3), pose[9 + k]!]);
  const both = world.map((r) => [0, 1, 2, 3].map((j) => r[0]! * rows[0]![j]! + r[1]! * rows[1]![j]! + r[2]! * rows[2]![j]! + (j === 3 ? r[3]! : 0)));
  return [['가', carved([W, D, T], [bite], digits === undefined ? {} : { digits }), m(world)], ['나', tail, m(both)]];
}
/** 넣은 수로 셈한 답. 막힌 두 변의 여유가 2 mm 안인 쪽이 있어야 끼운 것이다 */
export function tenonWant({ at, hole: [w, t, deep], tenon: [a, b, long], step, by: [da, db] = [0, 0], up = 0, blunt = 0 }: TenonSpec): TenonCase['want'] {
  const shoulder = step[0] > 0 || step[1] > 0;
  const inside = long - up;
  const room = [at === 'groove' || at === 'stopped' ? null : w - a, t - b, at === 'through' ? null : deep - (shoulder ? long : inside)];
  const snug = [room[0], room[1]].some((v) => v !== null && Math.abs(v!) <= 2);
  // 1 mm보다 얕게 든 것은 붙은 폭이 모자라 붙은 판으로 보지 않는다(571차)
  if (blunt || inside < 1 || !snug) return null;
  const past = (gap: number | null, d: number): number => (gap === null || gap < 0 ? 0 : Math.max(0, Math.abs(d) - gap / 2));
  // 한쪽 끝이 막힌 홈: 막힌 끝 쪽으로 나간 만큼만
  const wide = at === 'stopped' ? Math.max(0, da + a / 2 - w / 2) : past(room[0]!, da);
  return { size: [a, b], long: inside, room, up: shoulder ? up : 0, over: [wide, past(room[1]!, db)] };
}
export function tenonCase(roll: () => number): TenonCase & { digits: number | undefined; slack: number } {
  const ri = (x: number, y: number): number => x + Math.floor(roll() * (y - x + 1));
  const pick = <X,>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const at = pick(['face', 'face', 'through', 'edge', 'edge', 'groove', 'stopped'] as const);
  const digits = pick([undefined, undefined, 4, 3]);
  const slack = digits === 3 ? 0.09 : digits === 4 ? 0.03 : 0.004;
  const room = (): number => pick([0, 0, 0.3, 0.5, 1, 1.6, 2.6, -0.5, -1.4]);
  const [w, t, deep] = [ri(30, 60), pick([8, 10, 12.5]), at === 'through' ? T : ri(8, 25)];
  const [rw, rt, rd] = [room(), room(), pick([0, 0, 1, 2.5, -2, -0.5])];
  const step: [number, number] = pick([[6, 4], [6, 0], [0, 4], [6, 4], [0, 0]]);
  const spec: TenonSpec = {
    at,
    hole: [w, t, deep],
    tenon: [w - rw, t - rt, at === 'through' ? pick([T, T + 5, T - 6, T + 40]) : deep - rd],
    step,
    by: [pick([0, 0, 0, rw / 2, -rw / 2, 0.6, -1.2]), pick([0, 0, 0, rt / 2, 0.4, -0.8])],
    up: pick([0, 0, 0, 0.5, 3, 7]),
    turned: roll() < 0.4,
    blunt: roll() < 0.1 ? 1.5 : 0,
  };
  const spin = (): [number, number] => { const x = 2 * Math.PI * roll(); return [Math.cos(x), Math.sin(x)]; };
  const [[p, q], [r, s], [x, y]] = [spin(), spin(), spin()];
  const turn = [p * r, q * r, -s, p * s * y - q * x, q * s * y + p * x, r * y, p * s * x + q * y, q * s * x - p * y, r * x];
  const flip = roll() < 0.3 ? -1 : 1;
  const want = tenonWant(spec);
  const tags = [at, digits ? `소수 ${digits}자리` : '그대로 적은 좌표', flip < 0 ? '거울' : '바로', step.some((v) => v) ? '어깨 있음' : '끝을 통째로', spec.blunt ? '끝을 깎음' : want === null ? '끼운 것이 아님' : want.room.some((v) => v !== null && v < 0) ? '들어가지 않음' : want.over.some((v) => v > 0) ? '겹침' : want.up ? '덜 들어감' : want.room[1] === 0 || want.room[0] === 0 ? '꼭 맞음' : '여유'];
  return { parts: tenonParts(spec, [...turn.map((v) => flip * v), 50 * roll(), 50 * roll(), 50 * roll()], digits), want, tags, digits, slack };
}
/** 적은 것이 답과 다르면 그 글, 같으면 '' */
export function tenonDiff(joins: readonly PlateJoin[], rows: readonly { names: string[] }[], want: TenonCase['want'], slack: number): string {
  const got = joins.flatMap((j) => (j.tenons ?? []).map((t) => ({ ...t, name: rows[j[t.of][0]]!.names[0]!, a: rows[j.a[0]]!.names[0]!, kind: j.kind })));
  if (!want) return got.length ? `끼운 것이 아닌데 ${JSON.stringify(got)}` : '';
  if (got.length !== 1) return `맞춤 ${got.length}개, 답 ${JSON.stringify(want)}`;
  const g = got[0]!;
  const near = (x: number | null, y: number | null): boolean => (x === null || y === null ? x === y : Math.abs(x - y) <= slack);
  const same = g.name === '나' && g.a === '나' && g.kind === 'groove' && g.size.every((v, k) => near(v, want.size[k]!)) && near(g.long, want.long) && g.room.every((v, k) => near(v, want.room[k]!)) && near(g.up ?? 0, want.up) && [0, 1].every((k) => near(g.over?.[k] ?? 0, want.over[k]!));
  return same ? '' : JSON.stringify({ got: g, want });
}
