/**
 * 620차: 두 기기의 모음(pool.ts)을 하나로 — 화면은 poolview.ts다(DOM 없음). 전에는 다른 기기에서 저장한 모음을 열면 이 기기의 표시를 버려야 했다.
 *
 * - 현장은 파일의 지문으로 잇는다. 차례(글자)가 달라도 같은 현장이다. 저쪽에만 있는 현장은 더하고, 그 글자가 이쪽에서 쓰지 않은 것이면 그대로 둔다(이름표에 적혀 있다)
 * - 한쪽에서 고친 파일로 바꾼 현장은 합치지 않고 그렇다고 말한다: 번호가 달라 어느 부품의 표시인지 모르고, 새 현장으로 더하면 두 번 자르게 된다
 * - 표시는 파일 하나의 작업장과 같은 셈으로 합친다(shopmarks.ts mergeMarks): 단계마다 늦게 누른 쪽. 저쪽 기기의 파일에서 이미 자른 부품은 여기서도 잘랐다고 표시한다. 자르기 시작한 원판은 부품이 겹치지 않는 것만 더한다(laid.ts mergeLaid)
 * - 벌 수가 다르면 이 기기의 것이다: 넘는 벌의 표시는 버리고 그 수를 말한다
 * - 이 기기의 파일에서 따로 자른 부품이 저쪽의 자르기 시작한 원판에 들어 있으면 그 자리를 비운다: 두 번 자르게 된다
 * - 일의 양: 두 모음의 부품 수의 합
 */
import { siteLetter } from './partno';
import { readKept } from './keep';
import { cutKeys, dropped, isHeld, type Laid, type LaidSheet, mergeLaid, type Spot, tidy } from './laid';
import { type Job, jobAt, jobNo, kinOf, pieceAt, type Pool, siteOf } from './pool';
import { type DonePiece, type KeptDone, type Mask, mergeExtras, mergeMarks, mergeRedo, renamed, retimed, type Redo, type Timed, type Unredo } from './shopmarks';

export interface PoolMerged {
  /** 이 기기에 새로 더해진 부품의 수와, 한쪽에서 풀어 풀린 부품의 자리(PieceId.at) */
  more: number;
  less: { at: string; mine: Mask; theirs: Mask; now: Mask }[];
  /** 더할 자리가 없던 단계의 이름, 새로 든 현장, 고친 파일이라 합치지 못한 현장, 글자가 달라진 현장 */
  full: string[];
  added: Job[];
  apart: Job[];
  moved: Job[];
  /** 벌 수가 달라 버린 표시의 수와, 겹쳐서 쓰지 못한 원판이 있는가 */
  spare: number;
  other: boolean;
  /** 저쪽 기기의 파일에서 자르기 시작한 원판에 들었는데 이 기기에서는 앉힐 부품의 수: 그 파일의 표시도 옮겨야 두 번 자르지 않는다 */
  begun: number;
}
/** 저쪽 모음에서 이쪽에도 든 현장(같은 파일) */
export const shared = (mine: Pick<Pool, 'jobs'>, theirs: Pick<Pool, 'jobs'>): Job[] => theirs.jobs.filter((x) => !!x.key && mine.jobs.some((y) => y.key === x.key));

/** theirs를 mine에 합친다. mine을 고친다. kept: 이 기기의 그 파일에 적힌 표시 */
export function mergePools(mine: Pool, theirs: Pool, kept: (job: Job) => KeptDone | null | undefined = () => null): PoolMerged {
  const out: PoolMerged = { more: 0, less: [], full: [], added: [], apart: [], moved: [], spare: 0, other: false, begun: 0 };
  /** 저쪽의 차례 → 이쪽의 현장 */
  const to = new Map<number, Job>();
  for (const job of theirs.jobs) {
    const same = job.key ? mine.jobs.find((x) => x.key === job.key) : undefined;
    if (same) {
      to.set(job.id, same);
      if (same.id !== job.id) out.moved.push(same);
    } else if (kinOf(mine, job)) out.apart.push(job);
    else {
      const free = job.id >= mine.next;
      const made: Job = { ...job, id: free ? job.id : mine.next, rows: job.rows.map((r) => ({ ...r, pieces: r.pieces.map((p) => ({ ...p })) })) };
      mine.next = made.id + 1;
      mine.jobs.push(made);
      to.set(job.id, made);
      out.added.push(made);
      if (!free) out.moved.push(made);
    }
  }
  // 같은 판인지 고른 것: 새로 든 현장의 것만
  const lot = (id: string): string | null => { const [, no, key] = /^(\d+)\|([^]*)$/.exec(id) ?? []; const job = no && to.get(Number(no)); return job ? `${job.id}|${key}` : null; };
  for (const [a, b] of theirs.same) { const [x, y] = [lot(a), b && lot(b)]; if (x && y !== null && !mine.same.has(x) && out.added.some((j) => x.startsWith(`${j.id}|`))) mine.same.set(x, y); }

  // ── 표시 ──
  const { extra, to: stage, full } = mergeExtras(mine.done.extra ?? [], theirs.done.extra ?? []);
  out.full = full;
  /** 저쪽의 자리 → 이쪽의 부품. 넘는 벌은 null */
  const spots = new Map<string, Omit<DonePiece, 'mask'>>();
  const [of, when] = [new Map<string, Mask>(), new Map<string, readonly number[]>()];
  const home = { of: new Map(mine.done.list.map((x) => [x.at, x.mask] as const)), when: new Map((mine.done.when ?? []).map((x) => [x.at, x.t] as const)) };
  /** 저쪽 모음에서 한 표시 */
  const done = new Set(theirs.done.list.flatMap((x) => (x.mask ? [x.at] : [])));
  const closed = new Set<string>();
  for (const job of theirs.jobs) {
    const own = to.get(job.id);
    if (!own) continue;
    const rec = readKept(job.rec)?.done;
    const { extra: _, to: named } = mergeExtras(extra, rec?.extra ?? []);
    void _;
    const had = new Map((rec?.list ?? []).map((x) => [x.at, renamed(x.mask, named)] as const));
    const file = kept(own);
    const mineAt = new Map((file?.list ?? []).map((x) => [x.at, x] as const));
    const { to: homed } = mergeExtras(extra, file?.extra ?? []);
    const line = new Map(own.rows.flatMap((r) => r.pieces.map((p) => [p.at, { r, p }] as const)));
    for (const r of job.rows) for (const p of r.pieces) {
      const x = line.get(p.at);
      if (!x) continue;
      for (let c = 0; c < own.sets; c++) spots.set(pieceAt(job, c, p).at, { no: jobNo(own.id, x.r.no), ...pieceAt(own, c, x.p), unit: own.id });
      // 저쪽에서 파일을 모을 때 이미 자른 것: 이쪽에서는 아직 앉힐 부품이다
      const at = pieceAt(own, 0, x.p).at;
      if (out.added.includes(own)) continue;
      if (p.skip === 1 && !x.p.skip) of.set(at, had.get(p.at) ?? 1);
      else if (p.skip === 2 && !x.p.skip && !home.of.get(at)) out.begun++;
      else if (x.p.skip && !p.skip) {
        // 이 기기의 파일에서 이미 자른 것(또는 자르기 시작한 원판의 것). 저쪽에서도 표시했으면 모음의 표시로 합치고, 아니면 저쪽 원판의 그 자리를 비운다
        if (!done.has(pieceAt(job, 0, p).at)) { closed.add(at); continue; }
        const was = mineAt.get(p.at);
        if (was?.mask) { home.of.set(at, renamed(was.mask, homed)); const t = file?.when?.find((y) => y.at === p.at)?.t; if (t) home.when.set(at, retimed(t, homed)); }
        delete x.p.skip;
      }
    }
  }
  for (const x of theirs.done.list) {
    const p = spots.get(x.at);
    if (p) of.set(p.at, renamed(x.mask, stage));
    else if (to.has(jobAt(x.at)?.job ?? -1)) out.spare++;
  }
  for (const x of theirs.done.when ?? []) { const p = spots.get(x.at); if (p) when.set(p.at, retimed(x.t, stage)); }
  const pieces = new Map<string, Omit<DonePiece, 'mask'>>([...[...spots.values()].map((x) => [x.at, x] as const), ...mine.done.list.map(({ mask: _, ...x }) => (void _, [x.at, x] as const))]);
  const merged = mergeMarks(home, { of, when });
  [out.more, out.less] = [merged.more, merged.less];
  const list = [...merged.of].flatMap(([at, mask]): DonePiece[] => { const x = pieces.get(at); return x ? [{ ...x, mask }] : []; }).sort((a, b) => a.no - b.no);
  const paths = new Map([...(mine.done.when ?? []).map((x) => [x.at, x.path] as const), ...[...spots.values()].map((x) => [x.at, x.path] as const)]);
  const times = [...merged.when].flatMap(([at, t]): Timed[] => (paths.has(at) ? [{ at, path: paths.get(at)!, t }] : []));

  // ── 자르기 시작한 원판 ──
  const cuts = cutKeys(theirs.done);
  /** 이쪽에 없는 현장과 넘는 벌의 자리를 뺀 것 */
  const known = (s: Spot): boolean => (s.at ? spots.has(s.at) && !closed.has(spots.get(s.at)!.at) : to.has(siteOf(s.no)));
  const seat = (s: Spot): Spot => {
    const p = s.at ? spots.get(s.at) : undefined;
    const [old, job] = [siteOf(s.no), to.get(siteOf(s.no))];
    const no = job ? jobNo(job.id, s.no - jobNo(old, 0)) : s.no;
    const [was, now] = [`${siteLetter(old)}·`, job ? `${siteLetter(job.id)}·` : ''];
    return { ...s, ...(p ?? {}), no, ...(s.match && job && s.match.name.startsWith(was) ? { match: { ...s.match, name: `${now}${s.match.name.slice(was.length)}` } } : {}) };
  };
  let laid: Laid | undefined;
  if (theirs.done.laid) {
    // 굳은 장만: 굳지 않은 장은 다시 앉히면 바뀐다
    const held = (l: readonly LaidSheet[] = []): LaidSheet[] => l.filter((x) => isHeld(x, cuts));
    const less = dropped({ sheets: held(theirs.done.laid.sheets), bars: held(theirs.done.laid.bars) }, cuts, (s) => !known(s));
    const own = (l: readonly LaidSheet[] = []): LaidSheet[] => l.map((x) => ({ ...x, spots: x.spots.map(seat) }));
    laid = { sheets: own(less.sheets), ...(less.bars?.length ? { bars: own(less.bars) } : {}) };
  }
  // 저쪽에서 이미 앉혀 자르기 시작한 장이라, 어느 쪽의 표시로든 굳은 것이면 굳은 것이다
  const both = mergeLaid(mine.done.laid, laid, new Set([...cutKeys({ list }), ...cutKeys(mine.done), ...[...of.keys()]]));
  out.other = both.other;
  for (const [id, site] of theirs.gone) if (!mine.gone.some(([x]) => x === id) && !mine.jobs.some((x) => x.id === id)) mine.gone.push([id, site]);
  mine.next = mine.gone.reduce((m, [id]) => Math.max(m, id + 1), mine.next);
  // 622차: 다시 만든 기록과 뺀 것. 번호와 자리를 이쪽 현장의 것으로
  const [redo, unredo] = [theirs.done.redo ?? [], theirs.done.unredo ?? []].map((l) => l.flatMap((x) => { const job = to.get(siteOf(x.no)); return job ? [{ ...x, no: jobNo(job.id, x.no - jobNo(siteOf(x.no), 0)) }] : []; })) as [Redo[], Unredo[]];
  const redone = mergeRedo(mine.done, { redo: redo.map((x) => { const p = spots.get(x.at); return { ...x, at: p?.at ?? '', path: p?.path ?? x.path }; }), unredo });
  mine.done = tidy({ ...mine.done, redo: undefined, unredo: undefined, ...redone, list, ...(extra.length ? { extra } : {}), ...(times.length ? { when: times } : {}), ...(both.laid ? { laid: both.laid } : {}) });
  return out;
}
