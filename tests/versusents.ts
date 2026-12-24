/** 572차: 두 판의 부품을 견주는 시험의 도우미(시험 전용) — 모형 둘 → 견준 줄들과, 그것을 한 줄씩 적은 글 */
import type { MeshResult, PlateList, PlateRow, PlateVersus, PlateWork, VersusItem, VersusPart } from '../src/app/protocol';
import { openingScope, platesVersus } from '../src/convert/platesjob';
import { skpToScene } from '../src/index';
import { drilled, moved, scene, type Drill } from './mateents';
import { board, carved, T } from './plateents';
import { type Ents, type Model, type V, vffOf } from './twowriters';

export type Pair = PlateVersus & { now: PlateRow[] };
export async function answer(was: Model, now: Model, of: (m: Model) => Uint8Array = vffOf): Promise<MeshResult> {
  const read = (m: Model, name: string) => {
    const b = of(m);
    // 앱의 워커와 같은 선택(584차: 64비트 좌표)
    return skpToScene(b, { name, outline: true, extras: true, smooth: true, fine: true });
  };
  const s = read(now, 'now.skp');
  return platesVersus({ ...openingScope(s), plates: { label: '{0} {1}', guess: false, was: { name: 'was.skp', file: new Blob([]) } } }, 'now.skp', async (which) => (which === 'now' ? s : read(was, 'was.skp')));
}
export async function compared(was: Model, now: Model, of?: (m: Model) => Uint8Array): Promise<Pair> {
  const r = await answer(was, now, of);
  if (!r.versus || 'refused' in r.versus) throw new Error('견주지 못함');
  return { ...r.versus, now: (r.plates as PlateList).rows };
}
const n = (v: number): number => +v.toFixed(1);
export const work = (w: PlateWork): string => {
  const { kind, d, len, wide, depth, through, back, at, bore, slot, odd } = w;
  const size = [d === undefined ? '' : `d${n(d)}`, len === undefined ? '' : `${n(len)}`, wide === undefined ? '' : `x${n(wide)}`, odd ? '?' : ''].join('');
  const spot = bore ? `@변${bore.side} ${n(bore.at)}/${n(bore.z)}` : slot ? `@변${slot.side} ${n(slot.at)}/${n(slot.z)}` : at ? `@${at.map(n)}` : '';
  return `${kind} ${size}${depth === undefined ? '' : `h${n(depth)}`}${through ? '관통' : ''}${back ? '뒤' : ''}${spot}`;
};
/** 한 줄: 갈래, 앞 판의 이름×개수 → 지금 판의 이름×개수, 근거, 다른 점, 구멍·홈 */
export function say(r: Pair, x: VersusItem): string {
  const side = (rows: PlateRow[], l: VersusPart[]): string => l.map((p) => `${rows[p.row]!.names.join('·')}(${rows[p.row]!.size.map(n).join('x')})×${p.n}${p.maybe ? '?' : ''}`).join(' + ') || '-';
  const works = (x.works ?? []).map((w) => `${work(w.spec)} ${w.was}→${w.now}${w.lost ? ` -[${w.lost.map(work).sort().join(' ')}]` : ''}${w.more ? ` +[${w.more.map(work).sort().join(' ')}]` : ''}`);
  return [x.what, `${side(r.rows, x.was)} → ${side(r.now, x.now)}`, ...(x.by ? [x.by.join('+') || '모양'] : []), ...(x.diff ? [Object.keys(x.diff).join('+')] : []), ...works, ...(x.resized ?? []).map(([a, b]) => `${work(a)} ⇒ ${work(b)}`), ...(x.add ? ['더 뚫기만'] : []), ...(x.why ? [x.why] : []), ...(x.blank ? ['바탕은 같음'] : [])].join(' | ');
}
export const said = (r: Pair, but: VersusItem['what'][] = ['same']): string[] => r.items.filter((x) => !but.includes(x.what)).map((x) => say(r, x));

export { drilled, moved, scene, carved, T, type Drill, type Ents, type Model, type V };
/** 모든 면을 그 재질로 */
export const painted = (e: Ents, mat: number, side = mat): Ents => {
  const flat = e.faces!.map((f) => {
    const z = f.loops[0]!.map((v) => e.pts![v]![2]);
    return Math.max(...z) - Math.min(...z) < 1e-6;
  });
  return { ...e, faces: e.faces!.map((f, i) => ({ ...f, mat: flat[i] ? mat : side })) };
};

// ── 무작위 가구와 정해 둔 고침: 답은 부품마다 붙인 갈래의 이름(태그)으로만 셈한다
type Bite = [number, number, number, number, number, number];
interface Spec {
  id: string;
  name: string;
  size: V;
  /** 짓는 법: 상자로 파낸 것, 둥근 구멍을 낸 것, 연귀, 휜 변 */
  kind: 'carved' | 'drilled' | 'mitre' | 'curve';
  bites: Bite[];
  drills: Drill[];
  mat: number;
  side: number;
}
/** 거울로 놓으면 다른 부품인가: 막힌 자리가 있어야 하고, 끝에서 끝까지 한 꼴인 홈이나 턱 하나뿐이면 아니다 */
function handed({ kind, size: [x, , z], bites, drills }: Spec): boolean {
  if (kind === 'drilled') return drills.some((d) => d.depth !== undefined);
  const blind = bites.filter((b) => b[2] > 0 || b[5] < z);
  return blind.length > 0 && !(bites.length === 1 && bites[0]![0] === 0 && bites[0]![3] === x);
}
interface Spot {
  spec: Spec;
  at: V;
  turn: number;
  mirror: boolean;
}
export interface Want {
  what: string;
  was: [string, number] | null;
  now: [string, number] | null;
  diff: string;
}
/** 판의 여섯 자세(축을 서로 바꿔 놓은 것) — 모두 돌린 것이다 */
const TURNS = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 1, 0, 0, 0, 1, 1, 0, 0], [1, 0, 0, 0, 0, 1, 0, -1, 0], [0, 1, 0, -1, 0, 0, 0, 0, 1], [0, 0, 1, 1, 0, 0, 0, 1, 0], [-1, 0, 0, 0, -1, 0, 0, 0, 1]];
export function shaped(s: Spec, digits?: number): Ents {
  const [x, y, z] = s.size;
  const o = digits === undefined ? {} : { digits };
  const e =
    s.kind === 'carved' ? carved(s.size, s.bites, o)
    : s.kind === 'drilled' ? drilled(s.size, s.drills, digits)
    : s.kind === 'mitre' ? moved(drilled(s.size, [], digits), ([a, b, c]) => [a > x / 2 ? a - (z - c) : a, b, c])
    : board([[0, 0], [x, 0], ...Array.from({ length: 13 }, (_, k): [number, number] => { const t = (Math.PI * k) / 12; return [x / 2 + (x / 2) * Math.cos(t), y * 0.7 + y * 0.3 * Math.sin(t)]; })], z, [], o);
  return painted(e, s.mat, s.side);
}
export interface Case {
  was: Model;
  now: Model;
  want: Want[];
  tags: string[];
  /** 답을 하나로 셈할 수 없어 견주지 않는 까닭 */
  skip: string;
}
/**
 * 무작위 가구 하나와 고침 몇 개. 부품마다 떨어진 칸에 놓고 고침은 제자리에서 한다(새 부품은 빈 칸에). 같은 이름을 여럿이 쓰거나 이름이 없는 것, 같은 크기의 다른 부품, 여러 번 놓은 정의, 거울이 섞이고,
 * 정의와 놓은 차례 · 그룹 나눔 · 단위 · 좌표의 자릿수는 두 판이 저마다 다르다. 때로는 모형을 통째로 옮긴다(그때는 이름이 모두 다르다)
 */
export function versusCase(roll: () => number): Case {
  const ri = (a: number, b: number): number => a + Math.floor(roll() * (b - a + 1));
  const pick = <X,>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const tags = new Set<string>();
  const shift = roll() < 0.15;
  if (shift) tags.add('통째로 옮김');
  let [ids, cell] = [0, 0];
  const spots = (): V => [1600 * (cell % 5), 1600 * Math.floor(cell / 5) % 8000, 1600 * Math.floor(cell++ / 25)];
  const NAMES = ['선반', '선반', '문짝', '칸막이', '', 'Component'];
  const called = (): string => {
    const s = shift || roll() < 0.3 ? `부품 ${ids}` : pick(NAMES);
    return s === 'Component' ? `Component#${ids}` : s;
  };
  const seen = new Set<string>();
  const look = (s: Spec): string => JSON.stringify([s.size, s.kind === 'carved' || s.kind === 'drilled' ? '' : s.kind, s.bites, s.drills, s.mat, s.side]);
  const made = (size?: V): Spec => {
    for (;;) {
      const s = some(size);
      if (seen.has(look(s))) continue;
      seen.add(look(s));
      return s;
    }
  };
  const some = (size?: V): Spec => {
    const [x, y, z] = size ?? [ri(300, 900), ri(120, 280), pick([12, 15, 18, 25])];
    const kind = pick(['carved', 'carved', 'drilled', 'drilled', 'mitre', 'curve'] as const);
    const s: Spec = { id: `k${ids++}`, name: called(), size: [x, y, z], kind, bites: [], drills: [], mat: ri(0, 2), side: ri(0, 2) };
    if (kind === 'carved') {
      // 모서리 따냄 · 턱 · 홈 · 막힌 네모 자리 · 옆면 홈 · 뚫린 네모
      const way = pick(['민판', '따냄', '턱', '홈', '자리', '옆 홈', '창']);
      tags.add(way);
      if (way === '따냄') s.bites.push([0, 0, 0, ri(20, 60), ri(20, 50), z]);
      if (way === '턱') s.bites.push([0, 0, z / 2, x, ri(8, 15), z]);
      if (way === '홈') s.bites.push([0, ri(20, 40), z - 5, x, ri(45, 52), z]);
      if (way === '자리') s.bites.push([ri(30, 60), ri(20, 40), z - 6, ri(80, 120), ri(55, 58), z]);
      if (way === '옆 홈') s.bites.push([ri(30, 60), 0, 3, ri(90, 120), 10, z - 5]);
      if (way === '창') s.bites.push([ri(50, 60), ri(30, 40), 0, ri(80, 120), ri(50, 58), z]);
    } else if (kind === 'drilled') {
      const n = ri(1, 3);
      for (let k = 0; k < n; k++) s.drills.push(hole(s, k));
      tags.add('둥근 구멍');
    } else tags.add(kind === 'mitre' ? '연귀' : '휜 변');
    return s;
  };
  /** 가운데 줄을 피한 k째 자리의 구멍(위쪽 절반은 고침이 쓴다) */
  function hole(s: Spec, k: number): Drill {
    const [, y, z] = s.size;
    return { on: 'z+', at: [40 + 60 * k + ri(0, 20), ri(15, Math.floor(y / 2) - 15)], r: pick([2.5, 4, 6]), ...(roll() < 0.6 ? { depth: ri(5, z - 4) } : {}) };
  }
  const old: Spot[] = [];
  const put = (l: Spot[], spec: Spec, mirror = false): Spot => {
    const p = { spec, at: spots(), turn: ri(0, TURNS.length - 1), mirror };
    l.push(p);
    return p;
  };
  for (let k = ri(5, 9); k > 0; k--) {
    const spec = made();
    const n = pick([1, 1, 1, 2, 3, 4]);
    if (n > 1) tags.add('여러 번 놓음');
    for (let i = 0; i < n; i++) {
      const mirror = roll() < 0.25;
      if (mirror) tags.add(handed(spec) ? '거울(다른 부품)' : '거울(같은 부품)');
      put(old, spec, mirror);
    }
    if (roll() < 0.3) {
      tags.add('같은 크기의 다른 부품');
      put(old, made(spec.size));
    }
  }
  // 고침: 저마다 다른 부품에
  type Flow = { from: Spot; to: Spot | null; diff: string };
  const flows: Flow[] = old.map((from) => ({ from, to: from, diff: '' }));
  const fresh: Spot[] = [];
  const mine = [...new Set(old.map((p) => p.spec))].sort(() => roll() - 0.5);
  let skip = '';
  for (let k = ri(0, 4); k > 0 && mine.length > 2; k--) {
    const spec = mine.pop()!;
    const own = flows.filter((f) => f.from.spec === spec);
    const next: Spec = { ...spec, id: `k${ids++}`, bites: [...spec.bites], drills: [...spec.drills], size: [...spec.size] };
    const [, y, z] = spec.size;
    const works = spec.kind === 'carved' || spec.kind === 'drilled';
    const act = pick(['길이', '폭', '두께', '재질', '옆면 재질', '없앰', '하나 없앰', '하나 더', '새 부품', '갈라짐', '이름만', '자리만', ...(works ? ['더함', '더함', '따냄', '뺌', '옮김', '크기'] : []), '다른 것과 같게'] as const);
    let diff = '';
    if (act === '길이') [next.size[0], diff] = [next.size[0] + pick([-20, 0.3, 40, 100]), 'cut:size'];
    if (act === '폭') [next.size[1], diff] = [y + pick([0.3, 15, 40]), 'cut:size'];
    if (act === '두께') [next.size[2], diff] = [z + pick([0.3, 3, 6]), 'cut:thick'];
    if (act === '재질') [next.mat, diff] = [(spec.mat + 1) % 3, 'cut:mats'];
    if (act === '옆면 재질') [next.side, diff] = [(spec.side + 1) % 3, 'edge:edges'];
    // 두께에 딸린 자리는 앞면에서 판 깊이를 그대로 둔다(끝까지 판 것은 새 두께 그대로 — 더하고 빼면 끝자리가 달라 얇은 막이 남는다)
    if (act === '두께') next.bites = next.bites.map(([a, b, c, d, e, f]) => (c === 0 ? [a, b, c, d, e, f === z ? next.size[2] : f + next.size[2] - z] : f === z ? [a, b, c + next.size[2] - z, d, e, next.size[2]] : [a, b, c, d, e, f]));
    if (act === '길이' || act === '폭') next.bites = next.bites.map(([a, b, c, d, e, f]) => [a, b, c, d === spec.size[0] ? next.size[0] : d, e, f]);
    const blind = roll() < 0.6;
    if (act === '더함') {
      if (spec.kind === 'carved') next.bites.push([140, y / 2 + 10, blind ? z - 4 : 0, 170 + ri(0, 9), y / 2 + 24, z]);
      else next.drills.push({ on: 'z+', at: [140 + ri(0, 9), y - 20], r: 5, ...(blind ? { depth: 7 } : {}) });
      diff = 'drill:0/1/0';
    }
    if (act === '따냄' && spec.kind === 'carved') [diff, next.bites] = ['cut:form', [...next.bites, [spec.size[0] - 30, y - 25, 0, spec.size[0], y, z]]];
    if (act === '뺌' && spec.kind === 'drilled') {
      next.drills.pop();
      diff = 'drill:1/0/0';
    }
    if ((act === '옮김' || act === '크기') && spec.kind === 'drilled') {
      const d = next.drills.pop()!;
      next.drills.push(act === '옮김' ? { ...d, at: [d.at[0] + pick([0.4, 5]), d.at[1] + pick([0, 3])] } : { ...d, r: d.r + 1 });
      diff = act === '옮김' ? 'drill:1/1/0' : 'drill:0/0/1';
    }
    if (diff) {
      // 고친 것이 마침 다른 부품과 같아지는 것은 「다른 것과 같게」에서만
      if (seen.has(look(next))) continue;
      seen.add(look(next));
      tags.add(`고침: ${act}`);
      if (shift && new Set(own.map((f) => handed(spec) && f.from.mirror)).size > 1) skip = '통째로 옮긴 모형에서 왼쪽과 오른쪽이 함께 바뀜';
      for (const f of own) [f.to, f.diff] = [{ ...f.from, spec: next }, diff];
      continue;
    }
    if (act === '없앰') for (const f of own) f.to = null;
    else if (act === '하나 없앰') own[0]!.to = null;
    else if (act === '하나 더') put(fresh, spec, own[0]!.from.mirror);
    else if (act === '새 부품') {
      const s = made();
      s.name = `새것 ${s.id}`;
      for (let i = ri(1, 3); i > 0; i--) put(fresh, s);
    } else if (act === '갈라짐') {
      // 따로 만든 정의에는 번호가 붙는다
      next.size[0] += 50;
      next.bites = next.bites.map(([a, b, c, d, e, f]) => [a, b, c, d === spec.size[0] ? next.size[0] : d, e, f]);
      if (next.name) next.name += '#1';
      [own[0]!.to, own[0]!.diff] = [{ ...own[0]!.from, spec: next }, 'cut:size'];
    } else if (act === '이름만') for (const f of own) f.to = { ...f.from, spec: { ...spec, name: `고친 ${spec.name}` } };
    else if (act === '자리만') for (const f of own) f.to = { ...f.from, at: spots(), turn: ri(0, 5) };
    else if (act === '다른 것과 같게' && !shift) {
      // 이름이 서로 다르다고 말하면 바탕이 여럿 다른 것을 짝으로 보지 않는다
      const known = (s: Spec): boolean => !!s.name && !s.name.startsWith('Component');
      const other = mine.find((s) => s.size[2] === z && s !== spec && (s.name === spec.name || !known(s) || !known(spec)));
      if (!other) continue;
      // 자리가 절반 넘게 겹쳐야 같은 자리다
      if (other.size[0] * 2 < spec.size[0] || spec.size[0] * 2 < other.size[0] || Math.min(other.size[1], y) * Math.min(other.size[0], spec.size[0]) <= 0.55 * Math.max(other.size[1] * other.size[0], y * spec.size[0])) continue;
      for (const f of own) [f.to, f.diff] = [{ ...f.from, spec: other }, 'any'];
    } else continue;
    tags.add(`고침: ${act}`);
  }
  // 답: 갈래(부품과 놓은 손)마다의 수
  const key = ({ spec, mirror }: Spot): string => spec.id + (mirror && handed(spec) ? 'M' : '');
  const sums = [new Map<string, number>(), new Map<string, number>()] as const;
  const add = (m: Map<string, number>, s: string, n = 1): void => void m.set(s, (m.get(s) ?? 0) + n);
  const pairs = new Map<string, number>();
  const how = new Map<string, string>();
  const [gone, came] = [new Map<string, number>(), new Map<string, number>()];
  for (const { from, to, diff } of flows) {
    add(sums[0], key(from));
    if (!to) add(gone, key(from));
    else {
      add(sums[1], key(to));
      if (key(from) === key(to)) continue;
      add(pairs, `${key(from)} ${key(to)}`);
      how.set(`${key(from)} ${key(to)}`, diff);
    }
  }
  // 자리는 제 짝을, 이름은 이름이 바뀐 다른 부품의 짝을 가리키면 앱은 정하지 않는다(정한 규칙) — 답이 하나가 아니다
  const moved = flows.flatMap(({ from, to }) => (to && key(from) !== key(to) ? [[from.spec, to.spec] as const] : []));
  if (moved.some(([a, b]) => a.name && a.name !== b.name && moved.some(([c, d]) => d.id !== b.id && d.name === a.name && c.name !== a.name))) skip = '이름과 자리가 다른 부품을 가리킴';
  for (const p of fresh) {
    add(sums[1], key(p));
    add(came, key(p));
  }
  const want: Want[] = [];
  const spare = [new Map(gone), new Map(came)] as const;
  for (const [s, n] of sums[0]) {
    const m = sums[1].get(s);
    if (!m) continue;
    const [out, into] = [[...pairs].filter(([p]) => p.split(' ')[0] === s), [...pairs].filter(([p]) => p.split(' ')[1] === s)].map((l) => l.reduce((t, [, c]) => t + c, 0)) as [number, number];
    const [g, c] = [gone.get(s) ?? 0, came.get(s) ?? 0];
    if (out + g && into + c) skip = '한 부품이 줄고 늘기를 함께 함';
    const stay = Math.min(n, m);
    want.push({ what: g || c ? 'count' : 'same', was: [s, stay + g], now: [s, stay + c], diff: '' });
    spare[0].delete(s);
    spare[1].delete(s);
  }
  for (const [p, n] of pairs) {
    const [a, b] = p.split(' ') as [string, string];
    const only = (k: 0 | 1, s: string): number => {
      if ([...pairs.keys()].filter((q) => q.split(' ')[k] === s).length > 1) return 0;
      const v = spare[k].get(s) ?? 0;
      spare[k].delete(s);
      return v;
    };
    const [what, diff] = how.get(p)!.split(':') as [string, string?];
    want.push({ what, was: [a, n + only(0, a)], now: [b, n + only(1, b)], diff: diff ?? '' });
  }
  for (const [s, n] of spare[0]) want.push({ what: 'gone', was: [s, n], now: null, diff: '' });
  for (const [s, n] of spare[1]) want.push({ what: 'new', was: null, now: [s, n], diff: '' });
  // 두 판을 저마다 짓는다
  const model = (l: Spot[], by: V): Model => {
    const digits = pick([undefined, undefined, 4, 3]);
    const unit = pick([0, 2, 2, 4]);
    tags.add(['인치', '', 'mm', '', 'm'][unit]!).add(digits ? `소수 ${digits}자리` : '그대로 적은 좌표');
    const parts = [...l].sort(() => roll() - 0.5);
    const layers = [{ name: 'Layer0' }, ...[...new Set(parts.map(key))].map((name) => ({ name }))];
    const defs: NonNullable<Model['defs']> = [];
    const of = new Map<Spec, number>();
    const inst = (p: Spot): NonNullable<Ents['insts']>[0] => {
      let def = of.get(p.spec);
      if (def === undefined) of.set(p.spec, (def = defs.push({ name: p.spec.name, kind: 'component', ents: shaped(p.spec, digits) }) - 1));
      const m = TURNS[p.turn]!.map((v, i) => (p.mirror && i < 3 ? -v : v));
      return { kind: 'component', def, m: [...m, ...p.at.map((v, i) => (v + by[i]!) / 25.4), 1], layer: layers.findIndex((x) => x.name === key(p)) };
    };
    // 그룹 나눔은 판마다 다르다. 하나만 든 그룹은 이름 없는 것에 제 이름을 주므로 이름을 적지 않는다
    const loose = parts.map(inst);
    const insts: NonNullable<Ents['insts']> = [];
    while (loose.length) {
      const some = loose.splice(0, ri(1, 5));
      if (some.length < 2 || roll() < 0.4) insts.push(...some);
      else insts.push({ kind: 'group', def: defs.push({ name: 'Group#1', kind: 'group', ents: { insts: some } }) - 1, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] });
    }
    // 안에 든 정의가 먼저 적히므로 차례는 그대로 둔다
    return { materials: ['가', '나', '다'].sort(() => roll() - 0.5).map((name) => ({ name, rgb: [200, 180, 150] as V })), layers, defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]] };
  };
  const by: V = shift ? [ri(300, 900), 5000, ri(100, 300)] : [0, 0, 0];
  const was = model(old, [0, 0, 0]);
  const now = model([...flows.flatMap((f) => (f.to ? [f.to] : [])), ...fresh], by);
  // 재질의 차례가 판마다 다르므로 번호를 이름으로 다시 맞춘다
  for (const m of [was, now]) {
    const order = m.materials!.map((x) => ['가', '나', '다'].indexOf(x.name));
    for (const d of m.defs!) d.ents = d.ents.faces ? { ...d.ents, faces: d.ents.faces.map((f) => ({ ...f, mat: order.indexOf(f.mat!) })) } : d.ents;
  }
  return { was, now, want, tags: [...tags].filter(Boolean), skip };
}
/** 견준 줄을 답과 같은 꼴의 글로(갈래는 태그의 이름) */
export function told(r: Pair): string[] {
  return r.items.map((x) => {
    const side = (rows: PlateRow[], l: VersusPart[]): string => l.map((p) => `${rows[p.row]!.tags.join('/')}×${p.n}`).sort().join('+') || '-';
    const lost = (x.works ?? []).reduce((s, w) => s + (w.lost?.length ?? 0), 0);
    const more = (x.works ?? []).reduce((s, w) => s + (w.more?.length ?? 0), 0);
    const { mirror: _, ...rest } = x.diff ?? {};
    const d = x.what === 'drill' ? `${lost}/${more}/${x.resized?.length ?? 0}` : Object.keys(rest).join('+');
    return `${x.what} ${side(r.rows, x.was)} → ${side(r.now, x.now)} ${d}`.trim();
  }).sort();
}
export const wanted = (l: Want[]): string[] => l.map((x) => `${x.what} ${x.was ? x.was.join('×') : '-'} → ${x.now ? x.now.join('×') : '-'} ${x.diff}`.trim()).sort();
