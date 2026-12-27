/**
 * 620차: 공정 시간과 납기(leadview.ts)에 넣을 부품들(DOM 없음) — 파일 하나나 여러 현장의 모음에서 부품마다의 엣지 · 구멍 · 홈, 앉힌 원판, 든 가구, 작업장에서 한 단계를 모은다. 셈은 leadjob.ts다.
 *
 * - 세는 것은 가공 합계(worksum.ts)와 같은 것이다. 네모 자리와 접시 자리, 장부는 넣은 시간으로 셀 것이 없어 「부품 1개」의 시간만 든다
 * - 작업장의 「가공함」은 엣지까지 한 것이다(shopmarks.ts와 같은 뜻). 사람이 더한 단계는 엣지를 고른 부품만의 것이면 엣지, 이름이 「포장」이면 포장이다. 「실었음」은 포장까지, 「설치함」은 모두 한 것이다
 * - 622차: 사이에 끼운 공정은 작업장에 더한 단계의 이름이 같으면 그것으로 한 것을 안다. 그 뒤의 공정을 했으면 한 것이다. 칠할 넓이는 「칠하기」(paintview.ts)에서 받는다. 623차: 모음에서는 모을 때 담은 것(pool.ts coat)이다
 * - 모음에서 그 파일에서 이미 잘라 앉히지 않은 부품도 넣는다: 잘랐어도 붙이고 조립할 것은 남아 있다
 * - 일의 양: 부품의 수에 비례한다
 */
import type { EdgeView } from './edgeview';
import { fileText as F, type Mixed } from './filetext';
import type { FurnView, Unit } from './furnview';
import { uiText } from './i18n';
import type { LeadDates } from './leaddates';
import { type Added, type LeadPart, STEPS } from './leadjob';
import type { ShopSheet } from './nestview';
import { coatOf, type Job, type Pool, type PoolList } from './pool';
import type { PlateList } from './protocol';
import type { Picks } from './recut';
import { did, type ExtraStage, type KeptDone, keyOf, type Mask, readMarks } from './shopmarks';
import { workItems } from './worksum';

export interface LeadSiteIn extends LeadDates {
  name: Mixed;
  parts: LeadPart[];
  /** parts마다: 목록의 줄과, 이름표의 몇째(1부터, 목록에 없으면 0) */
  tags: { row: number; nth: number }[];
  units: Mixed[];
}
export interface LeadNeeds {
  sites: LeadSiteIn[];
  /** 앉힌 원판의 이름 */
  sheets: ReadonlyMap<string, string>;
  /** 앉히지 못했거나 그 파일에서 자르던 원판에 든 판의 수: 원판의 시간이 들지 않는다 */
  loose: number;
  /** 구멍이나 홈을 다 읽지 못한 부품의 수: 그만큼 시간이 적게 든다 */
  unread: number;
  /** 가구를 나누지 않아 한 가구로 셈한 현장들 */
  lump: Mixed[];
  /** 622차: 칠하는 공정이 있는데 칠할 부품을 모른다 */
  bare?: true;
  /** 623차: 칠하는 공정이 있는데 칠할 부품을 담지 않은 현장들 */
  dry?: Mixed[];
}
const HOLES = new Set(['through', 'blind', 'bore', 'barHole']);
const RUNS = new Set(['groove', 'slot', 'barSlot']);
const ODD = new Set(['sink', 'pocket', 'mortise', 'barPocket', 'odd', 'tenon', 'miter']);
const same = (a: string, b: string): boolean => [b, uiText(b)].some((x) => x.trim().toLowerCase() === a.trim().toLowerCase());
/** 작업장의 표시 → 한 공정들(leadjob.ts STEPS의 비트) */
export function doneOf(m: Mask, extra: readonly ExtraStage[] = []): number {
  if (!m) return 0;
  let out = 1;
  if (did(m, 2)) out |= 0b111;
  if (did(m, 3)) out |= 0b1111;
  for (const x of extra) if (did(m, x.id)) { if (x.edge || same(x.name, '엣지') || same(x.name, '엣지 붙이기')) out |= 0b11; if (same(x.name, '포장')) out |= 0b11111; }
  return out;
}
/** 622차: 끼운 공정까지. bits: 위의 것과 실었거나 설치한 것 */
export function doneWith(bits: number, m: Mask, extra: readonly ExtraStage[] = [], added: readonly Added[] = []): number {
  let out = bits;
  added.forEach((x, j) => {
    const at = STEPS.indexOf(x.after);
    if (extra.some((y) => did(m, y.id) && same(y.name, x.name))) {
      // 이 공정까지 한 것이다: 앞의 공정과, 같은 데에 먼저 끼운 것도
      out |= (1 << (at + 1)) - 1;
      added.forEach((y, k) => { const by = STEPS.indexOf(y.after); if (by < at || (by === at && k <= j)) out |= 1 << (STEPS.length + k); });
    }
  });
  added.forEach((x, j) => { const next = STEPS.indexOf(x.after) < 3 ? 3 : STEPS.indexOf(x.after) + 1; if (out & (1 << next)) out |= 1 << (STEPS.length + j); });
  return out;
}
/** 실었거나 설치한 묶음에 든 부품들의 자리 */
const spotsIn = (rec: KeptDone['load'], on: boolean): Set<string> => new Set((rec?.loads ?? []).flatMap((x) => (!on || x.on ? x.spots.map((s) => s.at) : [])));
const sheetsIn = (sheets: readonly ShopSheet[]): { at: Map<string, string>; names: Map<string, string> } => {
  const [at, names] = [new Map<string, string>(), new Map<string, string>()];
  for (const { no, name, pieces } of sheets) { names.set(String(no), name); for (const p of pieces) at.set(keyOf(p.row, p.nth), String(no)); }
  return { at, names };
};

export function fileNeeds({ name, list, edges, picks, furn, boards, dates, added = [], paint = null }: {
  name: Mixed; list: PlateList; edges: Pick<EdgeView, 'cut' | 'cutLoops' | 'chosen'>; picks: Picks | null; furn: Pick<FurnView, 'units' | 'owner' | 'pieces' | 'marked'>; boards: readonly ShopSheet[] | null; dates: LeadDates;
  /** 622차: 끼운 공정들과, 칠할 부품마다의 넓이(고르지 않았으면 null) */
  added?: readonly Added[]; paint?: ReadonlyMap<string, Pick<LeadPart, 'area' | 'flip'>> | null;
}): LeadNeeds {
  const { units } = furn;
  const at = new Map<Unit, number>(units.map((u, i) => [u, i]));
  const done = furn.marked() ?? { list: [] };
  const pieces = furn.pieces();
  const { of } = readMarks(done, pieces);
  const [sent, fixed] = [spotsIn(done.load, true), spotsIn(done.put, false)];
  const { at: seats, names } = sheetsIn(boards ?? []);
  const work = new Map<number, Pick<LeadPart, 'edge' | 'run' | 'holes'> & { odd: boolean }>();
  for (const x of workItems(list, edges, picks).items) {
    const w = work.get(x.row) ?? { edge: 0, run: 0, holes: 0, odd: false };
    work.set(x.row, w);
    if (x.kind === 'edge') { if (x.exact.startsWith('0|')) w.edge += x.len ?? 0; } else if (HOLES.has(x.kind)) w.holes += x.count;
    else if (RUNS.has(x.kind)) w.run += x.len ?? 0;
    else if (ODD.has(x.kind)) w.odd = true;
  }
  const site: LeadSiteIn = { name, parts: [], tags: [], units: units.length ? units.map((u) => u.name) : [[]], ...dates };
  let [loose, unread] = [0, 0];
  list.rows.forEach((r, row) => {
    const own = picks ? (picks.get(row) ?? []) : Array.from({ length: r.count }, (_, k) => k);
    if (r.side || r.tilt) unread += own.length;
    const w = work.get(row);
    for (const nth of own) {
      const u = furn.owner(row, nth);
      const id = pieces.id(row, nth).at;
      const sheet = r.bar ? undefined : seats.get(keyOf(row, nth));
      const mask = of.get(keyOf(row, nth)) ?? 0;
      const bits = doneWith(doneOf(mask, done.extra) | (sent.has(id) ? 0b11111 : 0) | (fixed.has(id) ? 0b111111 : 0), mask, done.extra, added);
      if (!r.bar && sheet === undefined && boards && !(bits & 1)) loose++;
      site.parts.push({ unit: units.length ? (u ? at.get(u)! : -1) : 0, edge: (w?.edge ?? 0) / own.length, run: (w?.run ?? 0) / own.length, holes: (w?.holes ?? 0) / own.length, done: bits, ...paint?.get(keyOf(row, nth)), ...(w?.odd ? { odd: true } : {}), ...(sheet === undefined ? {} : { sheet }), ...(r.bar || (boards && sheet === undefined) ? { bar: true } : {}) });
      site.tags.push({ row, nth: nth + 1 });
    }
  });
  return { sites: site.parts.length ? [site] : [], sheets: names, loose, unread, lump: units.length ? [] : [name], ...(!paint?.size && added.some((x) => x.paint && x.on) ? { bare: true as const } : {}) };
}

/** kept: 저마다의 파일에 적힌 표시 */
export function poolNeeds({ pool, now, boards, kept, added = [] }: { added?: readonly Added[]; pool: Pool; now: PoolList; boards: readonly ShopSheet[] | null; kept: (job: Job) => KeptDone | null | undefined }): LeadNeeds {
  const { of } = readMarks(pool.done, now.pieces);
  const { at: seats, names } = sheetsIn(boards ?? []);
  /** 현장의 줄 → 모은 목록의 줄과, 그 파일의 몇째 · 몇째 벌 → 모은 목록의 몇째 */
  const lines = new Map<string, { row: number; nth: Map<string, number> }>(now.at.map(({ job, row: r, own }, row) => [`${job.id} ${r}`, { row, nth: new Map(own.map(([n, c], k) => [`${n} ${c}`, k])) }]));
  let [loose, unread] = [0, 0];
  const lump: Mixed[] = [];
  const sites = pool.jobs.map((job): LeadSiteIn => {
    const file = kept(job);
    const mine = new Map((file?.list ?? []).map((x) => [x.at, x.mask]));
    const [sent, fixed] = [spotsIn(file?.load, true), spotsIn(file?.put, false)];
    const nos = [...new Set(job.rows.flatMap((r) => r.pieces.map((p) => p.unit)))].filter(Boolean).sort((a, b) => a - b);
    const names_ = new Map(job.units);
    const site: LeadSiteIn = { name: [F(job.site)], parts: [], tags: [], units: [], ...(job.due ? { due: job.due } : {}), ...(job.ready ? { ready: job.ready } : {}) };
    if (!nos.length) lump.push(site.name);
    for (let c = 0; c < job.sets; c++) {
      const base = site.units.length;
      const tail = job.sets > 1 ? [` (${c + 1}/${job.sets})`] : [];
      if (nos.length) for (const no of nos) site.units.push([names_.get(no) ? F(names_.get(no)!) : `가구 ${no}`, ...tail]);
      else site.units.push(tail);
      job.rows.forEach((r, i) => {
        const { row, nth: at } = lines.get(`${job.id} ${i}`)!;
        const sums = new Map(r.sums);
        const [holes, run] = [sums.get('hole') ?? 0, sums.get('groove') ?? 0];
        const odd = (['sink', 'pocket', 'tenon', 'miter'] as const).some((k) => sums.get(k));
        if (r.draw?.side || r.draw?.tilt) unread += r.pieces.length;
        const edge = (r.rims ?? []).reduce((s, x) => s + x.all, 0) / r.pieces.length;
        r.pieces.forEach((p, n) => {
          const nth = at.get(`${n} ${c}`);
          const key = nth === undefined ? '' : keyOf(row, nth);
          const sheet = key && !r.bar ? seats.get(key) : undefined;
          // 여러 벌이면 그 파일의 표시는 어느 벌의 것인지 모른다: 모든 벌을 한 것이라 모든 벌에
          const [mask, extra] = [key ? (of.get(key) ?? 0) : p.skip === 1 ? (mine.get(p.at) ?? 1) : 0, key ? pool.done.extra : file?.extra];
          const bits = doneWith(doneOf(mask, extra) | (sent.has(p.at) ? 0b11111 : 0) | (fixed.has(p.at) ? 0b111111 : 0), mask, extra, added);
          if (!r.bar && sheet === undefined && boards && !(bits & 1)) loose++;
          site.parts.push({ unit: nos.length ? (p.unit ? base + nos.indexOf(p.unit) : -1) : base, edge, run, holes, done: bits, ...(odd ? { odd: true } : {}), ...(sheet === undefined ? {} : { sheet }), ...(r.bar || (boards && sheet === undefined) ? { bar: true } : {}), ...(p.coat ? { area: p.coat, flip: !!p.flip } : {}) });
          site.tags.push({ row, nth: nth === undefined ? 0 : nth + 1 });
        });
      });
    }
    return site;
  });
  const dry = added.some((x) => x.paint && x.on) ? pool.jobs.filter((job) => !coatOf(job)).map((job): Mixed => [F(job.site)]) : [];
  return { sites, sheets: names, loose, unread, lump, ...(dry.length ? { dry } : {}) };
}
