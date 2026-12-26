/**
 * 590차: 「판 부품」 탭의 「치수 도면」(누를 때 받는 조각) — 가구가 다 됐을 때의 모양을 앞 · 위 · 오른쪽에서 보고, 전체 크기와 칸의 안쪽 치수를 넣어 인쇄하고 DXF로 저장한다.
 * 손님에게 보이고, 놓을 자리에 들어가는지 재고, 조립한 뒤 맞춰 보는 종이다. 전에는 부품마다의 가공 도면과 조립 그림뿐이었다.
 *
 * - 선과 가림은 convert/hide.ts, 재고 놓는 셈은 sizelay.ts. 연 파일의 장면에서 바로 셈하고 파일을 다시 읽지 않는다
 * - 그리는 것은 「판 부품」 목록에 든 것(판 · 각재와 판이 아닌 것까지) 가운데 지금 화면에 보이는 것이다. 숨기거나 태그를 끄면 다시 그린다. 떨어뜨려 놓은 동안에도 모형의 제자리로 그린다
 * - 부드러운 모서리와 숨긴 모서리는 그리지 않는다. 둥근 것은 겉선을 그린다. 단면을 켜 두었어도 자르지 않은 모양이다
 * - 592차: 모형에 가구가 여럿이면(furnview.ts) 모두 함께 그리거나 하나만 그린다. 하나는 저마다 바로 놓고 그 가구의 앞에서 본다. 판 두께의 번호도 그 가구의 것만 적는다
 * - 어림한 값에는 「≈」, 적지 못한 치수와 비스듬히 놓여 줄어 보이는 부품은 몇 개인지 종이에 적는다
 */
import type { DxfLoop, DxfText, P2 } from '../convert/dxf';
import { dxfSteps } from '../convert/dxf';
import { MESH_MIME } from '../convert/rules';
import { type Apart, apartsOf, boxOf, pace, pieceOf, within } from './apartmesh';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob, printPages } from './exporter';
import { visibleParts } from './exportparts';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { type FurnView, type Kind, kindName, type Unit, unitOptions } from './furnview';
import type { Side } from './furniture';
import { mixNodes, mixText, uiText } from './i18n';
import { groupSection, hint } from './panel';
import { loadPaper, savePaper } from './paperstore';
import { noOf } from './partno';
import { nameOf } from './partscsv';
import { MARGIN, PAPERS, scaleName } from './printscale';
import type { PlateList } from './protocol';
import { type Ask, type Plan, planOf, type Sheet, sheetOf } from './sizelay';
import { addRange, nodeRanges, normalizeRanges, runStops, subtractRanges } from './tree';
import { mmPerSceneUnit, plainUnit, usesDecimalComma } from './units';

type Ranges = { start: number; count: number }[];
const SIDES = [
  '3D 보기의 앞쪽',
  '3D 보기의 오른쪽',
  '3D 보기의 뒤쪽',
  '3D 보기의 왼쪽',
] as const;
/** 종이에서 머리와 적을 것이 차지하는 높이(mm) */
const [HEAD, FOOT] = [18, 34];

/** 길이의 글: 0.02 mm 안에서 맞는 가장 짧은 자리(mm는 둘째 자리까지). 파일의 수가 32비트라 763.99로 읽힌 764를 764로 적고, 19.05는 19.1로 줄이지 않는다 */
export function sizeText(mm: number, per: number): string {
  const v = mm / per;
  const most = 2 + Math.ceil(Math.log10(per));
  for (let k = 0; k < most; k++) if (Math.abs(Number(v.toFixed(k)) - v) * per <= 0.02) return fmtNum(v, k);
  return fmtNum(v, most);
}

/** 그릴 것을 장면에서 모은다(mm, 첫 부품의 자리에서). 조금씩 나눠 돈다. own: 그 부품들만 */
export function* gather(d: Pick<SkpDoc, 'scene' | 'tree' | 'extras'>, list: Pick<PlateList, 'rows' | 'other'>, shown: ReadonlyMap<number, readonly { start: number; count: number }[] | null>, own?: readonly Apart[]): Generator<void, Pick<Ask, 'bodies' | 'edges' | 'silent' | 'rows'>> {
  const { scene, tree: t, extras } = d;
  const n = scene.meshes.length;
  const mm = mmPerSceneUnit(scene.units);
  const base = [0, 0, 0];
  const bodies: Ask['bodies'][number][] = [];
  const nodes = new Set<number>();
  const loose: Apart[] = [];
  const lines = new Map<number, Ranges>();
  const add = (item: number, ranges: readonly { start: number; count: number }[]): void => {
    if (item >= n) lines.set(item, [...(lines.get(item) ?? []), ...ranges]);
  };
  let first = true;
  const all = own ?? apartsOf(d, list);
  yield;
  for (const [part, a] of all.entries()) {
    if (bodies.length % 32 === 31) yield;
    const from = a.from.flatMap(({ item, tris }) => {
      if (!shown.has(item)) return [];
      const some = shown.get(item);
      const seen = some ? within({ tris }, some) : null;
      const left = seen ? Uint32Array.from(seen.flatMap(({ start, count }) => [...tris.subarray(start, start + count)])) : tris;
      return left.length ? [{ item, tris: left }] : [];
    });
    if (!from.length) continue;
    const seen = { ...a, from };
    if (first) boxOf(d, seen).min.forEach((v, c) => (base[c] = v));
    first = false;
    bodies.push({ row: a.row, tris: pieceOf(d, seen, base).tris, part });
    if (a.lines) for (const { item, ranges } of a.lines) add(item, ranges);
    else {
      loose.push(seen);
      nodes.add(a.path.at(-1) ?? -1);
    }
  }
  // 한 그룹 안의 덩이와 그룹에 넣지 않은 것: 그 자리에 바로 든 모서리 가운데 그 덩이들의 둘레에 든 것
  const near = new Map<number, Ranges>();
  for (const node of nodes) {
    if (node >= 0) for (const [item, ranges] of nodeRanges(t!, scene, node, true)) near.set(item, [...(near.get(item) ?? []), ...ranges]);
    else if (t) {
      const stop = runStops(t, scene);
      t.runNode.forEach((of, r) => {
        if (of !== -1) return;
        const item = t.runItem[r]!;
        const l = near.get(item);
        if (l) addRange(l, t.runStart[r]!, stop[r]! - t.runStart[r]!);
        else near.set(item, [{ start: t.runStart[r]!, count: stop[r]! - t.runStart[r]! }]);
      });
    }
  }
  const [edges, silent]: [number[], number[]] = [[], []];
  const boxes = loose.map((a) => boxOf(d, a));
  const inside = (p: readonly number[]): boolean => boxes.some(({ min, max }) => [0, 1, 2].every((c) => p[c]! > min[c]! - 0.05 / mm && p[c]! < max[c]! + 0.05 / mm));
  const collect = function* (from: ReadonlyMap<number, Ranges>, check: boolean): Generator<void> {
    for (const [item, ranges] of from) {
      if (item < n) continue;
      const l = scene.lines[item - n]!;
      if (extras?.soft.has(l.id)) continue;
      const hid = extras?.hidden.has(l.id);
      const some = shown.get(item);
      if (!hid && some === undefined) continue;
      const own = normalizeRanges([...ranges]);
      const to = hid ? silent : edges;
      for (const { start, count } of hid || !some ? own : subtractRanges(own, subtractRanges([{ start: 0, count: l.positions.length / 6 }], some)))
        for (let k = start; k < start + count; k++) {
          if (k % 1024 === 1023) yield;
          const p = Array.from({ length: 6 }, (_, c) => l.positions[6 * k + c]! + (l.origin?.[c % 3] ?? 0));
          if (check && !(inside(p.slice(0, 3)) && inside(p.slice(3)))) continue;
          for (let c = 0; c < 6; c++) to.push((p[c]! - base[c % 3]!) * mm);
        }
    }
  };
  yield* collect(lines, false);
  yield* collect(near, true);
  return { bodies, edges: Float64Array.from(edges), silent: Float64Array.from(silent), rows: list.rows };
}

const g = (v: number): string => String(+v.toFixed(3));
/** 종이의 그림(mm, y는 아래로) */
export function sizeSvg({ size: [w, tall], solid, dashed, dims, words }: Sheet): string {
  const path = (l: readonly number[], style: string): string => {
    let d = '';
    for (let k = 0; k < l.length; k += 4) d += `M${g(l[k]!)} ${g(tall - l[k + 1]!)}L${g(l[k + 2]!)} ${g(tall - l[k + 3]!)}`;
    return d ? `<path ${style} d="${d}"/>` : '';
  };
  const text = words.map(({ at: [x, y], tall: size, text: s, turned }) => `<text x="${g(x)}" y="${g(tall - y + 0.35 * size)}" font-size="${size}"${turned ? ` transform="rotate(-90 ${g(x)} ${g(tall - y)})"` : ''}>${s}</text>`);
  // 좌표와 앱이 적은 글뿐이다(파일 글 없음)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g(w)} ${g(tall)}" width="${g(w)}mm" height="${g(tall)}mm" stroke="#000" stroke-linecap="round" fill="none" font-family="system-ui, sans-serif" text-anchor="middle">${path(dashed, 'stroke-width=".15" stroke-dasharray="1.4 .8" stroke="#555"')}${path(solid, 'stroke-width=".35"')}${path(dims, 'stroke-width=".13"')}<g fill="#000" stroke="#fff" stroke-width=".7" paint-order="stroke">${text.join('')}</g></svg>`;
}
/** 실제 크기의 DXF에 둘 것: 종이의 mm에 축척을 곱한다. file: 파일 단위 하나의 mm */
export function sizeDxf(s: Sheet, file: number): { loops: DxfLoop[]; texts: DxfText[]; size: P2; dash: number } {
  const k = s.scale / file;
  const cut = (l: readonly number[], layer: string): DxfLoop[] => Array.from({ length: l.length / 4 }, (_, i) => ({ layer, segs: [{ kind: 'line', a: [l[4 * i]! * k, l[4 * i + 1]! * k], b: [l[4 * i + 2]! * k, l[4 * i + 3]! * k] }] }));
  return {
    loops: [...cut(s.solid, 'VISIBLE'), ...cut(s.dashed, 'HIDDEN'), ...cut(s.dims, 'DIM')],
    texts: s.words.map(({ at: [x, y], tall, text, turned }) => ({ at: [x * k, y * k], h: tall * k, text, mid: true, ...(turned ? { turned } : {}) })),
    size: [s.size[0] * k, s.size[1] * k],
    dash: 1.4 * k,
  };
}

/** 그림에 적지 못한 것과 줄어 보이는 것: 종이와 탭에 함께 적는다 */
const missed = (p: Plan, s: Sheet): Mixed[] => [
  ...(p.askew ? [[`이 방향에서 비스듬히 놓여 줄어 보이는 부품 ${fmtCount(p.askew)}개: 그 크기는 부품 목록에서 보세요.`]] : []),
  ...(s.lost ? [[`자리가 없어 적지 않은 치수 ${fmtCount(s.lost)}개: 더 큰 종이를 고르세요.`]] : []),
  ...(s.unseen ? [[`가려져 있어 적지 않은 치수 ${fmtCount(s.unseen)}개: 가려진 선을 켜면 적습니다.`]] : []),
];
/** 591차: 자리가 없어 적지 못한 안쪽 치수가 어느 칸의 것인가 */
const missedAt = (s: Sheet, n: (mm: number) => string, unit: string): Mixed[] =>
  s.missed.map(({ axis, gap: { a, b, from, to, about } }) => {
    const said = `${about ? '≈ ' : ''}${n(b - a)}`;
    return axis
      ? mix`안쪽 높이 ${F(said)} ${F(unit)}: 맨 아래에서 ${n(a)}부터 ${n(b)}까지, 왼쪽 끝에서 ${n(from)}부터 ${n(to)}까지`
      : mix`안쪽 폭 ${F(said)} ${F(unit)}: 왼쪽 끝에서 ${n(a)}부터 ${n(b)}까지, 맨 아래에서 ${n(from)}부터 ${n(to)}까지`;
  });
/** 그림 아래에 적을 것. own: 그 줄의 것만 */
export function notesOf(p: Plan, s: Sheet, list: Pick<PlateList, 'rows'>, align: boolean, n: (mm: number) => string, unit: string, own?: ReadonlyMap<number, number>): Mixed[] {
  const thick = new Map<string, number[]>();
  list.rows.forEach((r, i) => {
    if (!r.bar && (!own || own.has(i))) thick.set(n(r.size[2]), [...(thick.get(n(r.size[2])) ?? []), noOf(list.rows, i)]);
  });
  const deg = fmtNum(Math.abs(p.tilt), 1);
  return [
    ...(thick.size ? [mix`판 두께: ${F([...thick].map(([t, l]) => mixText(mix`${F(`${t} ${unit}`)}(${F(l.join(', '))}번)`)).join(' · '))}`] : []),
    ...(p.widths.length || p.heights.length ? [['도면 안의 치수는 앞에서 볼 때 마주 본 두 판 사이의 안쪽입니다. 문과 뒤판처럼 앞을 보는 판은 세지 않습니다.']] : []),
    ...(p.own.some(Boolean) ? [['안쪽 치수선은 판과 각재만, 바깥 치수선은 손잡이처럼 판이 아닌 것까지 잰 것입니다.']] : []),
    ...(p.round.some(Boolean) || [...p.widths, ...p.heights].some((x) => x.about) ? [['「≈」는 둥근 데의 끝에서 잰 어림입니다. SketchUp은 원을 꺾은선으로 그려 실제 원보다 조금 작을 수 있습니다.']] : []),
    ...(p.tilt && align ? [[`모형에 ${deg}° 돌려 놓인 것을 바로 놓고 그렸습니다.`]] : []),
    ...missed(p, s),
    ...missedAt(s, n, unit),
    ['위쪽은 위에서, 오른쪽은 오른쪽에서 본 모양입니다. 도면에서 재지 말고 적힌 값을 쓰세요.'],
  ];
}

export class SizeView {
  private list: PlateList | null = null;
  private plan: Plan | null = null;
  private opened = false;
  /** 셈을 멈추는 표: 바뀌면 앞의 것은 그만둔다 */
  private turn = 0;
  private busy = false;
  private failed = '';
  /** 그린 때의 보이기 */
  private seen = '';
  private paper: string;
  private hidden = true;
  /** 나눈 모형을 모두 함께 볼 때의 앞. 기억하지 않는다 */
  private side: Side = 0;
  private align = true;
  /** 592차: 그릴 가구. null이면 모두 함께 */
  private unit_: Unit | null = null;
  private body: HTMLElement | null = null;
  private said: Mixed[] = [];
  /** 상태 칸에 적어 둔 글: 같은 글을 다시 넣으면 화면 읽기가 거듭 읽는다 */
  private told = '';

  constructor(
    private readonly d: SkpDoc,
    /** DXF를 저장했다(방문 통계) */
    private readonly track: () => void,
    private readonly furn: FurnView,
    /** 594차: 부품 번호를 적은 종이를 인쇄했다 */
    private readonly out: () => void = () => {},
  ) {
    this.paper = loadPaper(d.units);
  }

  /** 목록이 바뀌었다 */
  set(list: PlateList | null): void {
    this.turn++;
    this.list = list;
    this.plan = null;
    this.unit_ = null;
    this.busy = false;
    this.failed = '';
    this.said = [];
  }
  open(): void {
    this.opened = true;
    if (!this.plan) this.start();
    else this.changed();
  }
  close(): void {
    this.opened = this.busy = false;
    this.turn++;
  }
  /** 숨기거나 켠 것이 있다: 그린 것과 달라졌으면 다시 그린다 */
  changed(): void {
    if (this.opened && this.list && JSON.stringify(visibleParts(this.d)) !== this.seen) this.start();
  }

  /** 592차: 가구를 나눈 것이 달라졌다. 그리던 가구가 없어졌으면 모두 함께로 */
  regroup(): void {
    const was = this.unit_;
    this.unit_ = was && (this.furn.units.find((u) => u.no === was.no) ?? null);
    if (this.unit_ !== was) {
      this.plan = null;
      if (this.opened) return this.start();
    }
    this.tell();
  }

  /** 앞을 물을 가구: 고른 가구나, 나누지 않은 모형이면 모두가 든 하나(612차). 나눈 모형을 모두 함께 보면 null */
  private of(u: Unit | null): Unit | null {
    return u ?? (this.furn.units.length ? null : this.furn.whole);
  }
  private start(): void {
    const turn = ++this.turn;
    this.busy = true;
    this.failed = '';
    this.said = [];
    this.tell();
    this.draw(() => turn === this.turn).then((done) => {
      if (!done) return;
      this.busy = false;
      this.tell();
    }, (e: unknown) => {
      console.error(e);
      if (turn !== this.turn) return;
      this.busy = false;
      this.plan = null;
      this.failed = '도면을 그리지 못했습니다.';
      this.tell();
    });
  }
  /** 지금 화면에 보이는 것의 도면. keep: 그때의 보이기를 받는다 */
  private *steps(u: Unit | null, keep: (seen: string) => void = () => {}): Generator<void, { plan: Plan | null }> {
    const { d, align, furn } = this;
    const list = this.list!;
    // 누른 단추가 먼저 그려지게
    yield;
    const parts = visibleParts(d);
    keep(JSON.stringify(parts));
    const of = this.of(u);
    const side = of ? yield* furn.facing(of) : this.side;
    const own = yield* gather(d, list, new Map(parts), u?.own.map((i) => furn.aparts[i]!));
    return { plan: own.bodies.length ? yield* planOf({ ...own, side, align }) : null };
  }
  /** 그렸으면 true. 그사이 다른 것을 그리기 시작했으면 false */
  private async draw(alive: () => boolean): Promise<boolean> {
    await this.furn.ready();
    if (!alive()) return false;
    const got = await pace(this.steps(this.unit_, (seen) => (this.seen = seen)), alive);
    if (!got || !alive()) return false;
    this.plan = got.plan;
    if (!got.plan) this.failed = this.unit_ ? '이 가구의 부품이 모두 숨겨져 있어 그릴 것이 없습니다.' : '목록의 부품이 모두 숨겨져 있어 그릴 것이 없습니다.';
    return true;
  }
  private get n(): (mm: number) => string {
    const { per } = plainUnit(this.d.units);
    return (mm) => sizeText(mm, per);
  }
  /** 고른 종이에 놓은 그림 */
  private sheet(plan = this.plan, paper = this.paper): Sheet | null {
    const [w, tall] = PAPERS[paper]!;
    return plan && sheetOf(plan, [w - 2 * MARGIN, tall - 2 * MARGIN - HEAD - FOOT], this.hidden, [uiText('앞에서 본 모양'), uiText('위에서 본 모양'), uiText('오른쪽에서 본 모양')], this.n);
  }
  private get unit(): string {
    return plainUnit(this.d.units).name;
  }
  /** 전체 크기의 글 */
  private whole({ size, round }: Plan): Mixed {
    const name = this.unit;
    const [w, deep, tall] = size.map((v, i) => `${round[i] ? '≈ ' : ''}${this.n(v)}`);
    return mix`폭 ${F(w!)} × 깊이 ${F(deep!)} × 높이 ${F(tall!)} ${F(name)}`;
  }

  /** 상태와 그림만 다시 쓴다(칸의 초점은 그대로) */
  private tell(): void {
    const { body, plan } = this;
    if (!body) return;
    const error = body.querySelector<HTMLElement>('.nest-error')!;
    error.hidden = !this.failed;
    error.textContent = this.failed;
    const s = this.busy ? null : this.sheet();
    const comma = usesDecimalComma(document.documentElement.lang);
    const said: Mixed[] = this.busy ? [['도면을 그리는 중…']] : s ? [this.whole(plan!), mix`축척 ${scaleName(s.scale, comma)}`, ...missed(plan!, s), ...(s.missed.length ? [['적지 못한 안쪽 치수가 어느 칸의 것인지는 인쇄한 쪽에 적습니다.']] : []), ...this.said] : [];
    const told = JSON.stringify(said.map(mixText));
    if (told !== this.told) body.querySelector('.size-said')!.replaceChildren(...said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
    this.told = told;
    const show = body.querySelector<HTMLElement>('.size-show')!;
    show.hidden = !s;
    const svg = s ? sizeSvg(s) : '';
    show.innerHTML = svg;
    for (const b of body.querySelectorAll<HTMLButtonElement>('.size-print, .size-dxf')) b.disabled = !s;
    const turned = body.querySelector<HTMLElement>('.size-align')!;
    turned.hidden = !plan?.tilt;
    const { unit_: u, furn } = this;
    unitOptions(body.querySelector<HTMLSelectElement>('[data-size="unit"]')!, furn.units, u);
    body.querySelector<HTMLSelectElement>('[data-size="front"]')!.value = String(this.of(u) ? furn.sideOf(this.of(u)!) : this.side);
  }

  render(host: HTMLElement): void {
    if (!this.list) return;
    const paper = h('select', { class: 'nest-input', 'data-size': 'paper' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    paper.value = this.paper;
    paper.addEventListener('change', () => {
      savePaper(this.d.units, (this.paper = paper.value));
      this.tell();
    });
    const front = h('select', { class: 'nest-input', 'data-size': 'front' }, ...SIDES.map((name, i) => h('option', { value: String(i) }, name)));
    front.addEventListener('change', () => {
      const side = Number(front.value) as Side;
      // 가구 하나를 보는 중이거나 가구가 하나뿐이면 그 가구의 앞이다. 가구를 나누기 전에 고른 것은 나눈 다음에
      void this.furn.ready().then(() => {
        const of = this.of(this.unit_);
        if (of) this.furn.face(of, side);
        else this.side = side;
        this.start();
      });
    });
    const which = h('select', { class: 'nest-input', 'data-size': 'unit', 'data-i18n-skip': '' });
    which.addEventListener('change', () => {
      this.unit_ = this.furn.units.find((u) => String(u.no) === which.value) ?? null;
      this.start();
    });
    const under = h('input', { type: 'checkbox', 'data-size': 'hidden' });
    under.checked = this.hidden;
    under.addEventListener('change', () => {
      this.hidden = under.checked;
      this.tell();
    });
    const align = h('input', { type: 'checkbox', 'data-size': 'align' });
    align.checked = this.align;
    align.addEventListener('change', () => {
      this.align = align.checked;
      this.start();
    });
    const btn = (cls: string, label: string, run: () => void): HTMLElement => {
      const b = h('button', { class: `mini-btn ${cls}`, type: 'button' }, label);
      b.addEventListener('click', run);
      return b;
    };
    this.body = h(
      'div',
      { class: 'nest sizes' },
      hint('가구가 다 됐을 때의 모양을 앞, 위, 오른쪽에서 보고 전체 크기와 칸의 안쪽 치수를 넣습니다. 인쇄 창에서 PDF로 저장할 수도 있습니다.'),
      h(
        'div',
        { class: 'nest-fields' },
        h('label', { class: 'nest-field unit-field', hidden: true }, h('span', {}, '그릴 가구'), which),
        h('label', { class: 'nest-field' }, h('span', {}, '앞으로 볼 쪽'), front),
        h('label', { class: 'nest-field' }, h('span', {}, '종이'), paper),
      ),
      hint('고른 앞은 이 파일의 것으로 기억하고, 무늬 잇기와 만들기 전 점검, 조립 설명서, 견적서의 그림, 포장과 출고, 설치도도 이 앞을 따릅니다.'),
      h('label', { class: 'prow opt' }, under, h('span', { class: 'name' }, '가려진 선도 파선으로')),
      h('label', { class: 'prow opt size-align', hidden: true }, align, h('span', { class: 'name' }, '돌려 놓인 가구를 바로 놓고 그리기')),
      h('p', { class: 'nest-error', role: 'alert', hidden: true }),
      h('div', { class: 'size-said', role: 'status', 'data-i18n-skip': '' }),
      h('div', { class: 'size-show', 'aria-hidden': 'true', 'data-i18n-skip': '', hidden: true }),
      h('div', { class: 'file-acts' }, btn('size-print', '인쇄', () => this.print()), btn('size-dxf', 'DXF 저장', () => void this.save())),
      hint('목록에 있는 것 가운데 지금 화면에 보이는 것만 그립니다. 문 뒤의 칸을 보려면 문을 숨기거나 가려진 선을 켜세요.'),
      hint('DXF는 실제 크기이고 보이는 선은 도면층 VISIBLE, 가려진 선은 HIDDEN, 치수선은 DIM, 글은 TEXT에 둡니다. 치수는 선과 글이라 CAD에서 도형을 고쳐도 따라 바뀌지 않습니다.'),
      hint('축척대로 나오게 하려면 인쇄 창에서 배율을 100%로 두세요.'),
    );
    host.append(groupSection('치수 도면', this.body));
    this.told = '';
    this.tell();
  }

  private page(plan: Plan | null, paper: string, kind: Kind | null): HTMLElement | null {
    const s = this.sheet(plan, paper);
    return s && this.list && sizePage({ d: this.d, plan: plan!, sheet: s, paper, whole: this.whole(plan!), notes: notesOf(plan!, s, this.list, this.align, this.n, this.unit, kind ? this.furn.count(kind[0].own) : undefined), ...(kind ? { name: kindName(kind) } : {}) });
  }
  private print(): void {
    const page = this.page(this.plan, this.paper, this.unit_ && [this.unit_]);
    if (!page) return;
    printPages(page);
    this.out();
  }
  /** 591차: 작업 묶음에 넣을 쪽(고른 쪽과 켜고 끈 것은 이 묶음의 것 그대로). 접어 두었어도 그린다. 보이는 부품이 없으면 null. kind(592차): 그 가구만. 없으면 모두 함께 */
  async pack(paper: string, alive: () => boolean, kind: Kind | null = null): Promise<HTMLElement | null> {
    const u = kind?.[0] ?? null;
    await this.furn.ready();
    const kept = !this.busy && u === this.unit_ && JSON.stringify(visibleParts(this.d)) === this.seen ? this.plan : null;
    const plan = kept ?? (await pace(this.steps(u), alive))?.plan ?? null;
    return alive() ? this.page(plan, paper, kind) : null;
  }
  private async save(): Promise<void> {
    const s = this.sheet();
    if (!s) return;
    const unit = this.list!.unit;
    const { loops, texts, size, dash } = sizeDxf(s, unit === 'in' ? 25.4 : 1);
    const turn = this.turn;
    try {
      const text = await pace(dxfSteps(loops, size, unit, texts, dash), () => turn === this.turn);
      if (text === undefined) return;
      const name = nameOf(this.d.name, `-views${this.unit_ ? `-${this.unit_.no}` : ''}.dxf`);
      downloadBlob(new Blob([text], { type: MESH_MIME.dxf }), name);
      this.said = [[F(name)]];
      this.track();
    } catch (e) {
      console.error(e);
      this.said = [['DXF를 만들지 못했습니다.']];
    }
    this.tell();
  }
}

/** 인쇄할 쪽: 머리, 그림, 적을 것. name(592차): 어느 가구인가 */
export function sizePage(o: { d: Pick<SkpDoc, 'name'>; plan: Plan; sheet: Sheet; paper: string; whole: Mixed; notes: readonly Mixed[]; name?: Mixed }): HTMLElement {
  const [w, tall] = PAPERS[o.paper]!;
  const svg = sizeSvg(o.sheet);
  const date = new Date().toLocaleDateString(document.documentElement.lang || undefined);
  const comma = usesDecimalComma(document.documentElement.lang);
  return h(
    'div',
    { class: 'print-sheet print-size', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' },
    h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`),
    h('p', { class: 'draw-doc' }, ...mixNodes([F(o.d.name)]), ` · ${date}`),
    o.name ? h('p', { class: 'unit-name' }, ...mixNodes(o.name)) : null,
    h('p', { class: 'draw-size' }, ...mixNodes(joinMixed([o.whole, mix`축척 ${scaleName(o.sheet.scale, comma)}`]))),
    h('div', { class: 'size-fig', html: svg }),
    ...o.notes.map((m) => h('p', { class: 'draw-how' }, ...mixNodes(m))),
  );
}
