/**
 * 635차: 지은 COLLADA 파일을 다시 풀어 장면과 견준다(순수 셈, DOM 없음 — 워커에는 DOMParser가 없어 작은 XML 읽기를 둔다). 다르면 backjob.ts가 파일을 내지 않는다.
 *
 * - 면은 둘레 하나짜리(p)만 읽는다. 면을 나눈 조각이 같은 점을 두 번 지나거나 첫 꼭짓점에서 부채꼴로 나눈 넓이가 다르면 다르다고 한다
 * - 견주는 것: 놓인 자리마다의 이름, 꼭짓점의 자리, 재질마다의 넓이, 안팎을 가른 부피(면의 앞뒤가 뒤집히면 부호가 바뀐다), 속에 든 것의 수
 * - 견줄 값은 파일을 지을 때 이은 고리가 아니라 장면의 삼각형에서 바로 센다
 * - 일의 양: 파일의 글자 수와 놓인 자리마다의 꼭짓점
 */
import { compose, type Dae, detOf, type Paint, SAME, type Taken } from './dae';
import { cross, Weld } from './outline';
import type { V3 } from './remesh';

interface Tag { name: string; at: Record<string, string>; kids: Tag[]; text: string }
const plain = (s: string): string => s.replace(/&#(\d+);|&#x([0-9a-f]+);|&(amp|lt|gt|quot|apos);/gi, (_, d?: string, x?: string, n?: string) => (d ? String.fromCodePoint(Number(d)) : x ? String.fromCodePoint(Number.parseInt(x, 16)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n!.toLowerCase()]!));
/** 이 앱이 적은 꼴의 XML만 읽는다. 짝이 맞지 않으면 던진다 */
export function readXml(text: string): Tag {
  const root: Tag = { name: '', at: {}, kids: [], text: '' };
  const open = [root];
  let at = 0;
  for (;;) {
    const lt = text.indexOf('<', at);
    if (lt < 0) break;
    const now = open.at(-1)!;
    if (lt > at) now.text += text.slice(at, lt);
    const gt = text.indexOf('>', lt);
    if (gt < 0) throw new Error('닫히지 않은 꺾쇠');
    at = gt + 1;
    if (text[lt + 1] === '?') continue;
    if (text[lt + 1] === '/') { if (now.name !== text.slice(lt + 2, gt)) throw new Error(`짝이 맞지 않음 ${now.name}`); open.pop(); continue; }
    const alone = text[gt - 1] === '/';
    const body = text.slice(lt + 1, alone ? gt - 1 : gt);
    const cut = body.indexOf(' ');
    const tag: Tag = { name: cut < 0 ? body : body.slice(0, cut), at: {}, kids: [], text: '' };
    for (let k = cut; k >= 0 && k < body.length;) { const eq = body.indexOf('="', k); if (eq < 0) break; const end = body.indexOf('"', eq + 2); if (end < 0) throw new Error('닫히지 않은 따옴표'); tag.at[body.slice(k, eq).trim()] = plain(body.slice(eq + 2, end)); k = end + 1; }
    now.kids.push(tag);
    if (!alone) open.push(tag);
  }
  if (open.length !== 1) throw new Error('끝나지 않은 글');
  return root;
}
const kid = (t: Tag, name: string): Tag | undefined => t.kids.find((x) => x.name === name);
const kids = (t: Tag | undefined, name: string): Tag[] => t?.kids.filter((x) => x.name === name) ?? [];
const numbers = (s: string): number[] => { const l = s.trim().split(/\s+/).map(Number); if (l.some((v) => !Number.isFinite(v))) throw new Error('수가 아님'); return l; };

/** 놓인 것 하나: 세계 좌표(인치)의 점과, 재질마다의 넓이, 부피 */
export interface Placed { name: string; pts: V3[]; areas: Map<string, number>; /** 앞뒤를 가른 부피와, 면마다의 넓이 벡터의 합 */ volume: number; sum: V3; lines: number; /** 같은 점을 두 번 지나는 고리 */ knots: number; kids: Placed[] }
interface Body { pts: V3[]; faces: { ring: number[]; symbol: string }[]; lines: number }

/** 파일의 글 → 놓인 것들 */
export function readDae(text: string): { meter: number; up: string; roots: Placed[]; paints: Map<string, { color: number[]; alpha: number }> } {
  const doc = kid(readXml(text), 'COLLADA')!;
  const asset = kid(doc, 'asset')!;
  const effects = new Map(kids(kid(doc, 'library_effects'), 'effect').map((e) => { const l = kid(kid(kid(e, 'profile_COMMON')!, 'technique')!, 'lambert')!; return [e.at.id!, { color: numbers(kid(kid(l, 'diffuse')!, 'color')!.text).slice(0, 3), alpha: kid(l, 'transparency') ? Number(kid(kid(l, 'transparency')!, 'float')!.text) : 1 }] as const; }));
  const materials = new Map(kids(kid(doc, 'library_materials'), 'material').map((m) => [m.at.id!, { name: m.at.name ?? '', ...effects.get(kid(m, 'instance_effect')!.at.url!.slice(1))! }] as const));
  const bodies = new Map<string, Body>();
  for (const g of kids(kid(doc, 'library_geometries'), 'geometry')) {
    const mesh = kid(g, 'mesh')!;
    const xyz = numbers(kid(kids(mesh, 'source').find((s) => `#${s.at.id}` === kid(kid(mesh, 'vertices')!, 'input')!.at.source)!, 'float_array')!.text);
    const pts: V3[] = [];
    for (let i = 0; i < xyz.length; i += 3) pts.push([xyz[i]!, xyz[i + 1]!, xyz[i + 2]!]);
    const faces = kids(mesh, 'polygons').flatMap((p) => {
      const step = kids(p, 'input').length;
      const ring = (t: Tag): number[] => numbers(t.text).filter((_, k) => k % step === 0);
      // 구멍 난 면(ph)은 적지 않는다: 있어도 읽지 않으니 넓이가 어긋난다
      return kids(p, 'p').map((x) => ({ ring: ring(x), symbol: p.at.material ?? '' }));
    });
    if (faces.some((f) => f.ring.some((v) => !pts[v]))) throw new Error('없는 점');
    bodies.set(g.at.id!, { pts, faces, lines: kids(mesh, 'lines').reduce((n, l) => n + numbers(kid(l, 'p')!.text).length / 2, 0) });
  }
  const defs = new Map(kids(kid(doc, 'library_nodes'), 'node').map((n) => [n.at.id!, n] as const));
  const place = (n: Tag, up: readonly number[], depth = 0): Placed => {
    if (depth > 300) throw new Error('끝나지 않는 나무');
    const M = kid(n, 'matrix');
    const m = M ? numbers(M.text) : null;
    const own = m ? compose(up, [m[0]!, m[4]!, m[8]!, m[1]!, m[5]!, m[9]!, m[2]!, m[6]!, m[10]!, m[3]!, m[7]!, m[11]!]) : up;
    const out: Placed = { name: n.at.name ?? '', pts: [], areas: new Map(), volume: 0, sum: [0, 0, 0], lines: 0, knots: 0, kids: [] };
    for (const x of n.kids) {
      if (x.name === 'instance_geometry') {
        const b = bodies.get(x.at.url!.slice(1))!;
        const bound = new Map(kids(kid(kid(x, 'bind_material') ?? n, 'technique_common'), 'instance_material').map((i) => [i.at.symbol!, materials.get(i.at.target!.slice(1))!.name] as const));
        const at = b.pts.map(([p, q, r]): V3 => [own[0]! * p + own[3]! * q + own[6]! * r + own[9]!, own[1]! * p + own[4]! * q + own[7]! * r + own[10]!, own[2]! * p + own[5]! * q + own[8]! * r + own[11]!]);
        const used = new Set<number>();
        const o = at[b.faces[0]?.ring[0] ?? 0]!;
        const sign = detOf(own) < 0 ? -1 : 1;
        for (const { ring: l, symbol } of b.faces) {
          const s: V3 = [0, 0, 0];
          let size = 0;
          const p = at[l[0]!]!;
          if (new Set(l).size !== l.length) out.knots++;
          for (let k = 1; k + 1 < l.length; k++) { const [a, c, d] = [at[l[0]!]!, at[l[k]!]!, at[l[k + 1]!]!]; const w = cross([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]); size += Math.hypot(...w) / 2; for (let c2 = 0; c2 < 3; c2++) s[c2]! += w[c2]! / 2; }
          for (const v of l) used.add(v);
          const key = symbol ? (bound.get(symbol) ?? '?') : '';
          out.areas.set(key, (out.areas.get(key) ?? 0) + size);
          for (let c = 0; c < 3; c++) out.sum[c]! += sign * s[c]!;
          out.volume += (sign * ((p[0] - o[0]) * s[0] + (p[1] - o[1]) * s[1] + (p[2] - o[2]) * s[2])) / 3;
        }
        out.lines += b.lines;
        for (const v of used) out.pts.push(at[v]!);
      } else if (x.name === 'instance_node') {
        const d = defs.get(x.at.url!.slice(1));
        if (!d) throw new Error('없는 정의');
        const got = place(d, own, depth + 1);
        return { ...got, name: out.name || got.name };
      } else if (x.name === 'node') out.kids.push(place(x, own, depth + 1));
    }
    return out;
  };
  const view = kid(kid(doc, 'library_visual_scenes')!, 'visual_scene')!;
  return { meter: Number(kid(asset, 'unit')!.at.meter), up: kid(asset, 'up_axis')!.text, roots: kids(view, 'node').map((n) => place(n, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])), paints: new Map([...materials.values()].map((m) => [m.name, m] as const)) };
}

/** 무엇이 다른가. name: 그 자리의 이름 */
export interface Wrong { why: 'name' | 'tree' | 'points' | 'area' | 'volume' | 'paint' | 'unit'; name: string }
/** 파일을 다시 풀어 장면의 삼각형과 견준다. 같으면 빈 목록 */
export function proveDae({ text, roots, paints }: Pick<Dae, 'text' | 'roots' | 'paints'>, now: Taken, only?: ReadonlySet<number>): Wrong[] {
  let got: ReturnType<typeof readDae>;
  try {
    got = readDae(text);
  } catch {
    return [{ why: 'tree', name: '' }];
  }
  const out: Wrong[] = [];
  if (got.meter !== 0.0254 || got.up !== 'Z_UP') out.push({ why: 'unit', name: '' });
  for (const p of paints) { const q = got.paints.get(p.as); if (!q || p.color.some((v, c) => Math.abs(Math.min(1, Math.max(0, v)) - q.color[c]!) > 1e-6) || Math.abs(p.alpha - q.alpha) > 1e-6) out.push({ why: 'paint', name: p.name }); }
  /** 재질 → 파일에서의 이름 */
  const named = (p: Paint | null): string => (p ? (paints.find((q) => q.name === p.name && q.alpha === p.alpha && q.color.every((v, c) => v === p.color[c]))?.as ?? '?') : '');
  const check = (w: Dae['roots'][number], p: Placed | undefined): void => {
    if (!p) { out.push({ why: 'tree', name: w.name }); return; }
    if (p.name !== w.name) out.push({ why: 'name', name: w.name });
    if (p.kids.length !== w.kids.length) { out.push({ why: 'tree', name: w.name }); return; }
    const l = only && !only.has(w.node) ? undefined : now.lumps.get(w.node);
    const t = l?.tris ?? [];
    const [mine, theirs] = [new Weld(2 * SAME), new Weld(2 * SAME)];
    const o = t.length ? [t[0]!, t[1]!, t[2]!] : [0, 0, 0];
    let [volume, area] = [0, 0];
    const sum: V3 = [0, 0, 0];
    const areas = new Map<string, number>();
    for (let k = 0; k < t.length; k += 9) {
      const [a, b, c] = [0, 3, 6].map((x): V3 => [t[k + x]!, t[k + x + 1]!, t[k + x + 2]!]) as [V3, V3, V3];
      const s = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
      const v = Math.hypot(...s) / 2;
      if (!(v > 0)) continue;
      for (const q of [a, b, c]) mine.id(q);
      volume += ((a[0] - o[0]!) * s[0] + (a[1] - o[1]!) * s[1] + (a[2] - o[2]!) * s[2]) / 6;
      area += v;
      for (let c2 = 0; c2 < 3; c2++) sum[c2]! += s[c2]! / 2;
      const key = named(l!.paint[k / 9]!);
      areas.set(key, (areas.get(key) ?? 0) + v);
    }
    for (const q of p.pts) theirs.id(q);
    const off = (x: Weld, y: Weld): boolean => x.p.some((q) => y.id(q, false) < 0);
    if (off(mine, theirs) || off(theirs, mine)) out.push({ why: 'points', name: w.name });
    const slack = 1e-6 * area + 1e-3 + 4 * SAME * Math.sqrt(area);
    if ([...new Set([...areas.keys(), ...p.areas.keys()])].some((k) => Math.abs((areas.get(k) ?? 0) - (p.areas.get(k) ?? 0)) > slack) || p.knots) out.push({ why: 'area', name: w.name });
    // 기준점이 달라진 몫: 닫혔으면 0이다
    const shift = p.pts.length && t.length ? sum.reduce((m, v, c) => m + (o[c]! - p.pts[0]![c]!) * v, 0) / 3 : 0;
    // 기준점을 지나는 면은 거꾸로 감아도 부피가 그대로다: 넓이 벡터의 합도 본다
    if (Math.abs(p.volume - volume - shift) > 1e-6 * Math.abs(volume) + 1e-3 + 4 * SAME * area || sum.some((v, c) => Math.abs(v - p.sum[c]!) > slack)) out.push({ why: 'volume', name: w.name });
    w.kids.forEach((x, k) => check(x, p.kids[k]));
  };
  if (got.roots.length !== roots.length) out.push({ why: 'tree', name: '' });
  roots.forEach((w, k) => check(w, got.roots[k]));
  return out;
}
