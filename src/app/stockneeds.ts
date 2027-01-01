/**
 * 610차: 발주 목록(stockview.ts)이 셀 것을 모은다(DOM 없음) — 원판과 각재는 지금 배치의 장, 엣지는 가공 합계(worksum.ts)의 길이, 철물은 철물 목록의 개수 그대로다. 따로 세지 않는다.
 *
 * - 원판과 각재는 자르지 않은 장만 드는 것이다. 자르기 시작한 장은 이미 창고에서 나왔다: 장부에서 빼지 않았으면 가진 것에서 빼고 센다(begun). 다 자른 장은 장부에서 뺄지 묻는다(stock.ts cutOne)
 * - 엣지와 철물은 이 현장에 드는 것 모두다. 쓴 것은 사람이 「썼음」으로 적고, 그만큼 빠진다
 * - 재질을 칠하지 않은 판과 각재는 무엇을 살지 모른다(bare). 고른 재료는 그 현장에서만 쓴다
 * - 모은 현장(pool.ts)은 모은 배치의 장과, 현장마다의 엣지와 철물에 벌 수를 곱한 것이다. 엣지는 그 파일에서 이미 자른 부품의 것까지다: 자른 판에도 아직 붙이지 않았을 수 있다. 611차: 각재도 모은 원재에서 센다. 앞에 모아 각재를 담지 않은 현장은 그렇다고 말한다
 */
import type { BarView } from './barview';
import { barKey, boardKey, edgeKey, fixMark, goodsKey, type Run } from './costkey';
import type { EdgeView } from './edgeview';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount } from './format';
import type { GoodsView } from './goodsview';
import { mixText, uiText } from './i18n';
import { lotMark } from './neststore';
import type { NestView, StockSheet } from './nestview';
import type { Laid } from './laid';
import type { Pool } from './pool';
import type { PlateList } from './protocol';
import type { Picks } from './recut';
import { extrasOf } from './remakejob';
import type { KeptDone, Pieces } from './shopmarks';
import type { Need, Stuff } from './stock';
import { workItems } from './worksum';

/** 장 하나: 장부에서의 자리(드는 것으로 셀 때의 꼴)와 함께 */
export interface Cut extends Pick<StockSheet, 'no' | 'part' | 'cut' | 'rest' | 'mark'> {
  kind: 'board' | 'bar';
  need: Need;
  stuff: Stuff;
}
export interface Gathered {
  needs: Need[];
  /** 원판의 묶음들: 배치하기 전에도 장부의 토막을 쓰게 한다 */
  boards: Pick<Need, 'kind' | 'name' | 'dims' | 'mark'>[];
  /** 자르기 시작한 장들 */
  cuts: Cut[];
  /** 자르기 시작한 장을 모두 아는 갈래(적어 둔 배치를 아직 보이지 않으면 모른다) */
  known: ('board' | 'bar')[];
  /** 고른 부품만의 것이다: 이미 쓴 것은 다른 부품의 것이라 빼지 않는다 */
  some?: true;
  /** 세지 못해 빠진 것과, 알아 둘 것 */
  missing: Mixed[];
  notes: string[];
}
const tenths = (l: readonly number[]): string => l.map((v) => (Math.round(10 * v + 0.137) / 10).toFixed(1)).join('x');
/** 모형의 재질의 지문. 앞뒤의 차례는 보지 않는다 */
const markOf = (kind: Need['kind'], mats: readonly string[], dims: readonly number[], site: string): string => `${kind}|${kind === 'edge' ? dims.map((v) => v.toFixed(2)).join() : tenths(dims)}|${mats.length ? lotMark(JSON.stringify([...mats].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))) : `~${lotMark(site)}`}`;

/** 그 재질과 두께의 원판을 장부에서 부르는 것 */
export const boardNeed = (mats: readonly string[], thick: number, site: string): Gathered['boards'][number] => ({ kind: 'board', name: mats.join(' / '), dims: [thick], mark: markOf('board', mats, [thick], site) });
/** 622차: 그 재질과 단면의 원재를 장부에서 부르는 것 */
export const barNeed = (mats: readonly string[], dims: readonly number[], site: string): Pick<Need, 'kind' | 'name' | 'dims' | 'mark'> => ({ kind: 'bar', name: mats.join(' / '), dims: [...dims], mark: markOf('bar', mats, dims, site) });
const boardsOf = (nest: NestView, site: string): Gathered['boards'] => nest.kinds().map(({ mats, thick }) => boardNeed(mats, thick, site));
/** 장들 → 크기마다 드는 것과, 자르기 시작한 장 */
function sheetNeeds(kind: 'board' | 'bar', sheets: readonly StockSheet[], site: string): Pick<Gathered, 'needs' | 'cuts'> {
  const [needs, cuts]: [Map<string, Need & { parts: Map<number, number> }>, Cut[]] = [new Map(), []];
  for (const x of sheets) {
    const { mats, dims, size, off, turn, part } = x;
    const need: Need = {
      kind, name: mats.join(' / '), dims, size, n: 1, mark: markOf(kind, mats, dims, site), cost: off ? '' : kind === 'board' ? boardKey(mats, dims[0]!, size[0]!, size[1]!) : barKey(mats, dims as [number, number], size[0]!),
      ...(off ? { off: true } : {}), ...(turn ? { turn: true } : {}), ...(mats.length ? {} : { bare: true }),
    };
    if (x.cut) cuts.push({ kind, no: x.no, part, cut: x.cut, rest: x.rest, mark: `${kind}|${x.mark}`, need, stuff: { kind, name: need.name, dims } });
    // 설계가 바뀌어 남은 부품은 장부의 것이 아니다
    else if (!part) {
      const key = `${need.mark}|${tenths(size)}|${off}`;
      const had = needs.get(key);
      if (had) had.n++;
      else needs.set(key, { ...need, parts: new Map() });
      const { parts } = needs.get(key)!;
      for (const [u, v] of x.by) if (u?.site) parts.set(u.no, (parts.get(u.no) ?? 0) + v);
    }
  }
  return { needs: [...needs.values()].map(({ parts, ...x }) => ({ ...x, ...(parts.size ? { by: [...parts] } : {}) })), cuts };
}
/** 611차: 모은 현장의 재료비도 같은 말을 쓴다 */
export const [NEST, BARS] = ['원판: 아직 앉히지 않았습니다. 「원판에 앉히기」에서 배치하면 셉니다.', '각재: 아직 셈하지 않았습니다. 「각재 자르기」에서 셈하면 셉니다.'];
/** 611차 전에 모아 각재를 담지 않은 현장들 */
export const barless = (jobs: Pool['jobs']): Mixed[] => { const l = jobs.filter((x) => x.bars); return l.length ? [mix`각재를 담지 않은 현장입니다. 그 파일을 다시 더하면 셉니다: ${F(mixText(joinMixed(l.map((x) => [F(x.site)]), ', ')))}`] : []; };

export function fileNeeds(o: { site: string; list: PlateList; edges: EdgeView; picks: Picks | null; nest: NestView; bars: BarView; goods: GoodsView | null; run: Run; laid: Laid | undefined; /** 621차: 다시 만든 것들 */ redo?: { l: KeptDone['redo']; pieces: Pieces }; /** 625차: 「서랍과 레일」에서 넣은 레일: 이름, 길이, 조의 수 */ rails?: readonly (readonly [name: string, long: number, sets: number])[] | undefined; /** 631차: 「벽에 다는 장의 고정」에서 넣은 것: 이름과 개수. 632차: 「가구 속의 조명」의 것도 */ fixes?: readonly (readonly [name: string, n: number])[] | undefined }): Gathered {
  const { edges, picks, site, run } = o;
  const list = edges.seen(o.list);
  const made = (bar: boolean): boolean => list.rows.some((r, i) => !!r.bar === bar && (picks ? (picks.get(i)?.length ?? 0) : r.count) > 0);
  const [needs, cuts, missing, notes]: [Need[], Cut[], Mixed[], string[]] = [[], [], [], []];
  const take = (kind: 'board' | 'bar', got: ReturnType<NestView['stock']>): void => {
    const x = sheetNeeds(kind, got?.sheets ?? [], site);
    for (const y of x.needs) needs.push(y);
    for (const y of x.cuts) cuts.push(y);
  };
  const [nest, bars] = [made(false) ? o.nest.stock() : null, made(true) ? o.bars.stock() : null];
  if (made(false) && !nest) missing.push([NEST]);
  if (nest?.left) missing.push([`원판에 앉히지 못한 부품 ${fmtCount(nest.left)}개의 재료`]);
  if (made(true) && !bars) missing.push([BARS]);
  if (bars?.left) missing.push([`원재보다 긴 각재 ${fmtCount(bars.left)}개의 재료`]);
  take('board', nest);
  take('bar', bars);
  const { items } = workItems(list, edges, picks);
  const long = new Map<string, number>();
  for (const x of items) if (x.kind === 'edge' && x.exact.startsWith('0|')) { const mat = x.exact.slice(2); long.set(mat, (long.get(mat) ?? 0) + (x.len ?? 0)); }
  // 621차: 다시 만든 판의 엣지와 철물은 그만큼 더 든다. 원판은 이미 배치에 들어 있다
  const more = !picks && o.redo?.l?.length ? extrasOf(o.redo.l, o.redo.pieces, list, edges) : null;
  for (const [mat, mm] of more?.edge ?? []) long.set(mat, (long.get(mat) ?? 0) + mm);
  if (more) notes.push('다시 만든 부품에 더 드는 엣지와 철물까지 더했습니다.');
  for (const [mat, mm] of long) needs.push({ kind: 'edge', name: mat, dims: [edges.tape(mat)], size: [], n: Math.ceil(mm - 1e-6), mark: markOf('edge', [mat], [edges.tape(mat)], site), cost: edgeKey(mat, run) });
  if (items.some((x) => x.kind === 'edge' && x.exact.startsWith('1|'))) notes.push('엣지에는 안쪽 구멍의 둘레를 넣지 않았습니다. 길이는 「가공 합계」에 있습니다.');
  if (!long.size && list.rows.some((r) => r.rims)) notes.push('엣지는 「옆면 재질과 엣지」에서 엣지로 고른 재질만 더합니다.');
  if (picks) notes.push('고른 부품만 셉니다. 이미 쓴 것은 앞의 부품에 든 것이라 빼지 않습니다.');
  if (picks) missing.push(['철물: 고른 부품만 쓰는 동안에는 넣지 않습니다. 새로 살 것과 이미 산 것을 가릴 수 없습니다.']);
  else if (!o.goods?.known) missing.push(['철물: 세지 못했습니다.']);
  else for (const { key, title, size, mats, n, flip } of o.goods.usage()) needs.push(goodNeed(key, title, size, mats, n + (more?.goods.get(key) ?? 0), flip));
  // 625차: 모형에 그리지 않은 레일. 그린 것은 위에서 철물로 셌다
  if (!picks) for (const [name, long, sets] of o.rails ?? []) needs.push(railNeed(name, long, sets));
  if (!picks) for (const [name, n] of o.fixes ?? []) needs.push(fixNeed(name, n));
  return { ...(picks ? { some: true } : {}), needs, boards: boardsOf(o.nest, site), cuts, missing, notes, known: [...(nest || !o.laid?.sheets.length ? ['board' as const] : []), ...(bars || !o.laid?.bars?.length ? ['bar' as const] : [])] };
}
/** 이름이 같고 크기나 재질이 다른 철물은 다른 물건이다: 장부의 이름에 크기와 재질까지 적는다 */
const goodNeed = (mark: string, title: string, size: readonly number[], mats: readonly string[], n: number, flip = 0): Need => ({ kind: 'goods', name: [title, `${size.map((v) => String(Number(v.toFixed(1)))).join(' × ')} mm`, ...(mats.length ? [mats.join(', ')] : [])].join(' · '), dims: [], size: [], n, mark: `goods|${mark}`, cost: goodsKey(mark), ...(flip ? { flip } : {}) });

/** 레일 한 조. 이름과 길이가 같으면 다른 파일에서도 같은 물건이다 */
export const railNeed = (name: string, long: number, sets: number): Need => { const mark = lotMark(JSON.stringify(['rail', name, long.toFixed(1)])); return { kind: 'goods', name: [name || uiText('레일'), `${Number(long.toFixed(1))} mm`, uiText('한 조')].join(' · '), dims: [], size: [], n: sets, mark: `goods|${mark}`, cost: goodsKey(mark) }; };

/** 631차: 벽에 다는 고정. 632차: 조명의 프로파일 · 띠 · 안정기도. 이름이 같으면 다른 파일에서도 같은 물건이다 */
export const fixNeed = (name: string, n: number): Need => { const mark = fixMark(name); return { kind: 'goods', name: name || uiText('벽에 다는 고정'), dims: [], size: [], n, mark: `goods|${mark}`, cost: goodsKey(mark) }; };

export function poolNeeds(pool: Pick<Pool, 'jobs' | 'done'>, nest: NestView, bars: BarView, site: string, run: Run, /** 622차: 그 현장에서 다시 만든 부품들에 더 드는 엣지(mm) */ again: (id: number) => ReadonlyMap<string, number> | null = () => null): Gathered {
  const has = (bar: boolean): boolean => pool.jobs.some((x) => x.rows.some((r) => !!r.bar === bar));
  const [got, cut] = [nest.stock(), has(true) ? bars.stock() : null];
  const both = [sheetNeeds('board', got?.sheets ?? [], site), sheetNeeds('bar', cut?.sheets ?? [], site)];
  const [needs, cuts] = [both.flatMap((x) => x.needs), both.flatMap((x) => x.cuts)];
  const missing: Mixed[] = [];
  if (!got && has(false)) missing.push([NEST]);
  if (!cut && has(true)) missing.push([BARS]);
  if (cut?.left) missing.push([`원재보다 긴 각재 ${fmtCount(cut.left)}개의 재료`]);
  if (got?.left) missing.push([`원판에 앉히지 못한 부품 ${fmtCount(got.left)}개의 재료`]);
  const { jobs } = pool;
  const names = (l: readonly Pool['jobs'][number][]): Mixed => joinMixed(l.map((x) => [F(x.site)]), ', ');
  const old = jobs.filter((x) => !x.goods);
  for (const m of barless(jobs)) missing.push(m);
  if (old.length) missing.push(mix`철물을 담지 않은 현장입니다. 그 파일을 다시 더하면 셉니다: ${F(mixText(names(old)))}`);
  const all = new Map<string, Need & { at: Map<number, number> }>();
  const put = (need: Need, id: number, n: number): void => {
    let x = all.get(need.mark);
    if (!x) all.set(need.mark, (x = { ...need, n: 0, at: new Map() }));
    else if (need.flip) x.flip = (x.flip ?? 0) + need.flip;
    x.n += n;
    x.at.set(id, (x.at.get(id) ?? 0) + n);
  };
  let notes: string[] = [];
  for (const job of jobs) {
    const thick = new Map(job.tapes.map(([, mat, mm]) => [mat, mm]));
    const long = new Map<string, number>();
    for (const r of job.rows) for (const { mat, all: mm } of r.rims ?? []) long.set(mat, (long.get(mat) ?? 0) + mm * job.sets);
    const more = again(job.id);
    for (const [mat, mm] of more ?? []) long.set(mat, (long.get(mat) ?? 0) + mm);
    if (more?.size) notes = ['다시 만든 부품에 더 드는 엣지까지 더했습니다.'];
    for (const [mat, mm] of long) if (mm) { const dims = [thick.get(mat) ?? 0]; put({ kind: 'edge', name: mat, dims, size: [], n: 0, mark: markOf('edge', [mat], dims, site), cost: edgeKey(mat, run) }, job.id, Math.ceil(mm - 1e-6)); }
    // 627차: 그 파일에서 발주에 넣은, 그리지 않은 레일
    for (const [name, long_, sets] of job.rails ?? []) put({ ...railNeed(name, long_, sets), n: 0 }, job.id, sets * job.sets);
    for (const [name, n] of job.fixes ?? []) put({ ...fixNeed(name, n), n: 0 }, job.id, n * job.sets);
    for (const g of job.goods ?? []) put(goodNeed(g.mark, g.name, g.size, g.mats, 0, (g.flip ?? 0) * job.sets), job.id, g.n * job.sets);
  }
  return { needs: [...needs, ...[...all.values()].map(({ at, ...x }) => ({ ...x, by: [...at] }))], boards: boardsOf(nest, site), cuts, missing, notes, known: [...(got || !pool.done.laid?.sheets.length ? ['board' as const] : []), ...(cut || !pool.done.laid?.bars?.length ? ['bar' as const] : [])] };
}
