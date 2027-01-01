/**
 * 608차: 「판 부품」 탭의 「설치도」(누를 때 받는 조각) — 가구를 현장의 어느 벽 어디에 어떤 차례로 놓는지 벽마다의 입면과 평면, 차례의 표로 보이고 인쇄한다. 셈은 install.ts, 그림은 installlay.ts, 기억하는 꼴은 installs.ts다.
 * 전에는 만들고 싸고 실은 것을 설치하는 사람이 3D를 돌려 보며 벽에서의 거리와 높이를 하나씩 재야 했다.
 *
 * - 번호는 가구 번호 그대로다: 포장과 출고의 이름표, 조립 설명서와 같다. 어느 가구에도 들지 않은 것(상판)은 부품 번호로 부른다
 * - 벽인지 알 수 없는 것은 묻고, 고른 것과 고친 차례, 드나드는 문의 크기는 이 파일의 것으로 기억한다
 * - 이 차례가 맞다고 하지 않는다. 놓을 길이 비어 있는지만 본 것이고, 벽의 힘이나 앵커의 규격, 무게, 바닥의 기울기는 보지 않는다고 적는다
 * - 숨긴 것과 상관없이 목록에 든 것을 모형의 제자리로 본다. 문서는 바꾸지 않는다
 * - 작업장 화면(shopview.ts)의 「설치함」이 같은 차례를 쓴다
 * - 609차: 작업 묶음(packview.ts)에 넣고, 표는 CSV로, 평면과 입면은 실제 크기의 DXF 한 장으로 저장한다(installlay.ts puttingDxf)
 * - 일의 양: 처음에 든 삼각형의 수, 그림은 벽마다 그 벽의 것
 */
import { dxfSteps } from '../convert/dxf';
import type { Shape } from '../convert/hide';
import { shapeOf } from '../convert/hide';
import { MESH_MIME } from '../convert/rules';
import { boxOf, pace, pieceOf } from './apartmesh';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob, printPages } from './exporter';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import { mixNodes, mixText, uiText } from './i18n';
import { type Chain, type Layout, layOf, loneOf, mergeOrder, type Note, orderOf, passes, type Paths, pathsOf, type Role, ROLES, standUp, type Step, stepsOf, type Thing } from './install';
import { type Lay, type LayAsk, laySvg, planLay, puttingDxf, wallLay } from './installlay';
import { freshInstall, type InstallRules, plainInstall, putOf, type Putting, strayPuts, togglePut } from './installs';
import { freshRules, type LoadRec, wholeUnit } from './loads';
import { nestLength } from './neststore';
import { kindName } from './owners';
import { folder } from './packlay';
import { groupSection, hint } from './panel';
import { loadPaper, savePaper } from './paperstore';
import { noOf, timesText } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { names } from './platetext';
import { held } from './press';
import { MARGIN, PAPERS, scaleName } from './printscale';
import type { PlateList } from './protocol';
import { type Paper, PAPER_NAMES, SHEET_CSS, sheetPage, slotsOf, type Title } from './sheetlay';
import { turnOf } from './sizelay';
import { gather, sizeText } from './sizeview';
import { standOf } from './steplay';
import { nodeName } from './tree';
import { mmPerSceneUnit, plainUnit, usesDecimalComma } from './units';

export interface InstallHost {
  /** 차례나 놓을 것이 달라졌다(작업장 화면을 다시 그린다) */
  changed(): void;
  /** 번호를 적은 종이를 인쇄했거나 파일을 저장했다 */
  out(): void;
  /** 저장을 마쳤다(방문 통계) */
  track(format: 'dxf' | 'csv'): void;
  /** 630차: 칸에 넣을 가전의 표(정하지 않았으면 null) */
  niches?(cls: string): Promise<HTMLElement | null>;
  /** 631차: 벽에 다는 장의 고정의 표(넣은 것이 없으면 null) */
  hangs?(cls: string): Promise<HTMLElement | null>;
  /** 633차: 상판에 위에서 놓을 기구의 구멍과 배수구, 전선의 자리 */
  drops?(cls: string): Promise<HTMLElement | null>;
}
/** 놓을 것 하나에 적을 것(차례대로) */
export interface PutLine {
  key: string;
  step: number;
  name: Mixed;
  where: Mixed;
  size: string;
  notes: Mixed[];
  on: boolean;
  put: Putting;
  /** spots의 몇째 */
  spot: number;
}
const SKIP = { 'data-i18n-skip': '' };
const FAILED = '설치도를 만들지 못했습니다.';
const ROWS: Readonly<Record<Chain['how'], string>> = { floor: '바닥에 섬', hung: '벽에 걸림', over: '위에 얹음' };
/** 벽에서 떨어져 놓이는 것에서 네 쪽의 벽까지 */
const AWAY: readonly ((v: string) => string)[] = [
  (v) => `뒤쪽 벽까지 ${v}`,
  (v) => `앞쪽 벽까지 ${v}`,
  (v) => `왼쪽 벽까지 ${v}`,
  (v) => `오른쪽 벽까지 ${v}`,
];
const WRONG = '문의 크기는 0보다 큰 길이로 넣으세요.';
/** 한 화면에 그림이 들 칸(mm) */
const SCREEN = [180, 130] as const;
/** 609차: 작업 묶음의 쪽에서 머리와 제목, 적지 못한 치수의 줄이 차지하는 높이. DXF에 둘 그림 하나의 칸: 넓을수록 치수가 겹치지 않는다(mm) */
const PACK_HEAD = 30;
const DXF_ROOM = [390, 270] as const;
const letterOf = (k: number): string => (k < 26 ? '' : letterOf(Math.floor(k / 26) - 1)) + String.fromCharCode(65 + (k % 26));

interface World {
  /** 놓을 것들. 630차: 「현장 벽에 맞추기」가 가구에 든 상판을 떼어 다시 놓아 본다 */
  things: readonly Thing[];
  /** 사람이 정한 것: 벽인가 놓을 것인가 */
  as: ReadonlyMap<string, Role>;
  lay: Layout;
  paths: Paths;
  auto: number[];
  /** 놓을 것마다 든 부품(aparts의 차례)과 이름 */
  own: Map<string, readonly number[]>;
  units: Map<string, Unit>;
  shapes: Promise<{ shapes: Shape[]; edges: Float64Array } | undefined> | null;
}

export class InstallView {
  private list: PlateList | null = null;
  private turn = 0;
  private opened = false;
  private failed = '';
  private job: Promise<boolean> | null = null;
  private world: World | null = null;
  private said: Mixed = [];
  private bad = '';
  private typed: Partial<Record<'w' | 'h', string>> = {};
  private body: HTMLElement | null = null;
  private paper: string;
  private readonly folds: Record<string, boolean> = {};

  constructor(
    private readonly host: InstallHost,
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
  ) {
    this.paper = loadPaper(d.units);
  }

  set(list: PlateList | null): void {
    this.list = list;
    this.said = [];
    this.clear();
  }
  private clear(): void {
    this.turn++;
    [this.job, this.world, this.failed, this.bad, this.typed] = [null, null, '', '', {}];
  }
  /** 가구를 나눈 것이나 앞, 기억한 것이 달라졌다 */
  regroup(): void {
    const had = !!this.job;
    this.clear();
    if (this.opened) void this.run();
    else if (had) this.host.changed();
  }
  open(): void {
    this.opened = true;
    void this.run();
  }
  close(): void {
    this.opened = false;
  }

  // ───────────────────────── 셈 ─────────────────────────

  get rules(): InstallRules {
    return this.furn.kept?.install ?? freshInstall();
  }
  /** 616차: 잰 벽에 맞출 때 쓸 자리들(fitview.ts). own: 놓을 것마다 든 부품(aparts의 차례) */
  get placed(): Pick<World, 'lay' | 'own' | 'things' | 'as'> | null {
    return this.world;
  }
  get known(): boolean {
    return !!this.world;
  }
  get broken(): boolean {
    return !!this.failed;
  }
  private async run(): Promise<void> {
    this.draw();
    await this.ready();
    this.draw();
  }
  /** 잰다. 그사이 목록이 바뀌었거나 재지 못했으면 false */
  ready(): Promise<boolean> {
    return (this.job ??= this.measure());
  }
  private async measure(): Promise<boolean> {
    const { turn, furn } = this;
    const alive = (): boolean => turn === this.turn;
    try {
      if (!(await furn.ready()) || !alive() || !this.list) {
        if (alive()) this.failed = FAILED;
        return false;
      }
      const world = await pace(this.build(), alive);
      if (!world || !alive()) return false;
      this.world = world;
      this.host.changed();
      return true;
    } catch (e) {
      console.error(e);
      if (alive()) this.failed = FAILED;
      return false;
    }
  }
  private get base(): readonly number[] {
    const { aparts } = this.furn;
    return aparts.length ? boxOf(this.d, aparts[0]!).min : [0, 0, 0];
  }
  private *build(): Generator<void, World> {
    const { d, furn, base } = this;
    const { aparts, units } = furn;
    const own = new Map<string, readonly number[]>();
    const named = new Map<string, Unit>();
    const tris = new Map<number, Float64Array>();
    const part = (i: number): Thing['parts'][number] => { let t = tris.get(i); if (!t) tris.set(i, (t = pieceOf(d, aparts[i]!, base).tris)); return { tris: t, board: aparts[i]!.row >= 0 }; };
    const loose = function* (l: readonly (readonly number[])[]): Generator<void, Thing[]> {
      const out: Thing[] = [];
      for (const g of l) {
        const key = `p${furn.idOf(g[0]!)}`;
        const id = own.has(key) ? `p@${g[0]}` : key;
        own.set(id, g);
        out.push({ key: id, unit: -1, parts: g.map(part), front: null });
        yield;
      }
      return out;
    };
    const unit = function* (u: Unit, no: number): Generator<void, Thing> {
      const side = yield* furn.facing(u);
      const parts = u.own.map(part);
      yield;
      const { front } = standOf(turnOf(u.own.map((i, k) => ({ row: aparts[i]!.row, tris: parts[k]!.tris }))), side);
      own.set(`u${no}`, u.own);
      named.set(`u${no}`, u);
      return { key: `u${no}`, unit: no, parts, front };
    };
    const things: Thing[] = [];
    if (units.length) {
      for (const u of units) things.push(yield* unit(u, u.no));
      for (const t of yield* loose(furn.groups.filter((g) => !g.no).map((g) => g.own))) things.push(t);
    } else {
      // 나누지 않은 모형: 벽을 가르고 남은 것이 가구 하나다
      const { main, rest } = loneOf(yield* loose(furn.groups.map((g) => g.own)));
      const mine = main.flatMap((t) => own.get(t.key)!).sort((a, b) => a - b);
      own.clear();
      things.push(yield* unit({ no: 0, name: [], own: mine }, 1));
      for (const t of rest) { things.push(t); own.set(t.key, furn.groups.find((g) => t.key === `p${furn.idOf(g.own[0]!)}` || t.key === `p@${g.own[0]}`)!.own); }
    }
    const as = new Map(this.rules.as);
    const lay = yield* layOf(things, as);
    const paths = yield* pathsOf(lay);
    return { things, as, lay, paths, auto: orderOf(lay, paths), own, units: named, shapes: null };
  }
  /** 지금의 차례(spots의 몇째) */
  private get order(): number[] {
    const { lay, auto } = this.world!;
    const at = new Map(lay.spots.map((s, i) => [s.thing.key, i]));
    const { order } = this.rules;
    return order.length ? mergeOrder(auto.map((i) => lay.spots[i]!.thing.key), order).map((k) => at.get(k)!) : auto;
  }
  private get steps(): Step[] {
    const { lay, paths } = this.world!;
    return stepsOf(lay, paths, this.order);
  }
  private putting(key: string): Putting {
    const { own, lay } = this.world!;
    const unit = lay.spots.find((s) => s.thing.key === key)?.thing.unit ?? -1;
    return { key, unit, own: own.get(key)!.flatMap((i) => { const { row, nth } = this.furn.aparts[i]!; return row < 0 ? [] : [[row, nth] as const]; }) };
  }
  private get rec(): LoadRec | undefined {
    return this.furn.marked()?.put;
  }
  /** 그것을 설치했거나 풀었다고 고친 기록 */
  toggled(key: string): LoadRec | undefined {
    return togglePut(this.rec, this.putting(key), this.furn.pieces());
  }
  /** 작업장에서 표시했거나 되돌렸다 */
  marked(): void {
    this.draw();
  }

  // ───────────────────────── 글 ─────────────────────────

  private get unit(): string {
    return plainUnit(this.d.units).name;
  }
  private get per(): number {
    return plainUnit(this.d.units).per;
  }
  private n(mm: number): string {
    return sizeText(mm, this.per);
  }
  private long(mm: number): string {
    return `${this.n(mm)} ${this.unit}`;
  }
  private area(l: readonly number[]): string {
    return `${l.map((v) => this.n(v)).join(' × ')} ${this.unit}`;
  }
  /** 온 이름: 「가구 2 · 옷장」, 「12번 상판」 */
  private name(key: string): Mixed {
    const { units, own } = this.world!;
    const u = units.get(key);
    if (u) return u.no ? kindName([u]) : ['가구'];
    const { list, furn, d } = this;
    const l = own.get(key)!.map((i) => furn.aparts[i]!);
    const rows = [...new Set(l.filter((a) => a.row >= 0).map((a) => a.row))];
    if (rows.length === 1) return joinMixed([[`${noOf(list!.rows, rows[0]!)}번`], names(list!.rows[rows[0]!]!)]);
    if (rows.length) return joinMixed([[`${[...new Set(rows.map((r) => noOf(list!.rows, r)))].sort((a, b) => a - b).join(', ')}번`]]);
    const node = l[0]!.path[0] ?? l[0]!.node;
    return node >= 0 && d.tree ? [nameText(nodeName(d.tree, node))] : ['판이 아닌 것'];
  }
  /** 그림에 놓을 번호 */
  private mark(key: string): { text: string; on: boolean } {
    const { units, own } = this.world!;
    if (units.has(key)) return { text: key.slice(1), on: true };
    const row = own.get(key)!.map((i) => this.furn.aparts[i]!.row).find((r) => r >= 0);
    return { text: row === undefined ? '' : String(noOf(this.list!.rows, row)), on: false };
  }
  /** 짧게: 「가구 1, 2」, 「12번」, 「기둥」 */
  private who(l: readonly number[]): Mixed {
    const { lay } = this.world!;
    const keys = l.filter((i) => i >= 0).map((i) => lay.spots[i]!.thing.key);
    const nos = keys.filter((k) => k.startsWith('u')).map((k) => Number(k.slice(1))).sort((a, b) => a - b);
    const parts = keys.filter((k) => !k.startsWith('u')).map((k) => this.mark(k).text).filter(Boolean);
    return joinMixed([...(nos.length ? [mix`가구 ${F(nos.join(', '))}`] : []), ...(parts.length ? [[`${parts.join(', ')}번`]] : []), ...(l.includes(-1) ? [['벽이나 기둥']] : [])], ', ');
  }
  private noteText({ kind, spots, value }: Note): Mixed {
    const v = this.long(value);
    const texts: Record<Note['kind'], string> = {
      near: spots.length > 1 ? `사이가 ${v}` : `옆 벽까지 ${v}`,
      full: `양쪽 벽 사이에 남는 틈이 모두 ${v}`,
      lap: `서로 ${v} 겹쳐 그려짐`,
      back: `벽에서 ${v} 떨어져 있음`,
      bite: `벽이나 기둥과 ${v} 겹쳐 그려짐`,
      skew: `벽과 ${fmtNum(value, 1)}° 어긋남`,
      lift: `바닥에서 ${v} 떠 있게 그려짐`,
      top: `윗면의 높이가 ${v} 다름`,
      face: `앞면이 ${v} 어긋남`,
      behind: `뒤에 가려지는 작은 것 ${fmtCount(value)}개(콘센트나 밸브인지 확인)`,
      high: `천장보다 ${v} 높음`,
    };
    return [texts[kind]];
  }
  /** 놓을 것마다의 살필 것: 둘의 것은 뒤에 놓는 것에 적는다 */
  private notesOf(step: Step, order: readonly number[]): Mixed[] {
    const { lay } = this.world!;
    const { rules } = this;
    const i = step.spot;
    const s = lay.spots[i]!;
    const at = new Map(order.map((k, n) => [k, n]));
    const last = (l: readonly number[]): number => l.reduce((m, k) => (k >= 0 && (m < 0 || at.get(k)! > at.get(m)!) ? k : m), -1);
    const own = lay.notes.filter((x) => last(x.spots) === i).map((x): Mixed => { const others = x.spots.filter((k) => k !== i); return others.length && x.kind !== 'full' ? mix`${F(mixText(this.who(others)))}: ${F(mixText(this.noteText(x)))}` : this.noteText(x); });
    const ends = s.wall < 0 ? [] : lay.walls[s.wall]!.chains.flatMap((c) => [[c.from, c.stops[0]!, true], [c.to, c.stops.at(-1)!, false]] as const).flatMap(([e, stop, left]): Mixed[] => (e?.tight !== undefined && stop.spot === i && !stop.guest ? [[left ? `앞쪽에서는 왼쪽 벽까지 ${this.long(e.tight)}` : `앞쪽에서는 오른쪽 벽까지 ${this.long(e.tight)}`]] : []));
    const { door } = rules;
    const whole = s.thing.unit < 0 || this.assembled(s.thing.unit);
    const [a, b] = [...s.size].sort((p, q) => p - q) as [number, number];
    const up = standUp(s.size);
    return [
      ...(step.need.length ? [mix`먼저 놓을 것: ${F(mixText(this.who(step.need)))}`] : []),
      ...(step.walls.length ? [mix`놓을 길이 막혀 있습니다. 막는 것: ${F(mixText(this.who(step.walls)))}`] : []),
      ...ends,
      ...own,
      ...(whole && door.every(Boolean) && !passes(s.size, door) ? [[`드나드는 문(${this.area(door)})에 들지 않음: 가장 짧은 두 변 ${this.area([a, b])}`]] : []),
      ...(whole && s.thing.unit >= 0 && lay.ceiling !== null && s.how === 'floor' && s.size[2] < lay.ceiling - lay.floor.z && up > lay.ceiling - lay.floor.z ? [[`눕혀 들여와 세우면 대각선이 ${this.long(up)}라 천장(${this.long(lay.ceiling - lay.floor.z)})에 걸림`]] : []),
    ];
  }
  /** 조립한 채 싣는 가구인가(포장과 출고에서 고른 대로) */
  private assembled(no: number): boolean {
    return wholeUnit(this.furn.kept?.load ?? freshRules(), this.furn.units.length ? no : 0);
  }
  /** 벽을 따라 왼쪽 귀(corner)나 벽의 왼쪽 끝에서의 거리. 끝을 모르면 null */
  private fromOf(i: number): { at: number; corner: boolean } | null {
    const { lay } = this.world!;
    const s = lay.spots[i]!;
    const c = s.wall < 0 ? undefined : lay.walls[s.wall]!.chains.find((x) => x.stops.some((y) => y.spot === i && !y.guest));
    return c?.from ? { at: c.stops.find((x) => x.spot === i)!.a - c.from.at, corner: c.from.kind === 'corner' } : null;
  }
  /** 놓는 자리: 「벽 A · 왼쪽 귀에서 600 mm · 바닥에서 1,450 ~ 2,150 mm」 */
  private where(i: number): Mixed {
    const { lay } = this.world!;
    const s = lay.spots[i]!;
    const { z } = lay.floor;
    const from = this.fromOf(i);
    return joinMixed([
      s.wall < 0 ? ['벽에서 떨어짐'] : mix`벽 ${F(letterOf(s.wall))}`,
      ...(from ? [[from.corner ? `왼쪽 귀에서 ${this.long(from.at)}` : `벽의 왼쪽 끝에서 ${this.long(from.at)}`]] : []),
      ...(s.away ? AWAY.flatMap((say, k): Mixed[] => (s.away![k] === null ? [] : [[say(this.long(s.away![k]!))]])) : []),
      ...(s.how === 'over' ? [mix`${F(mixText(this.who(s.on)))} 위에`] : []),
      ...(s.how === 'floor' ? [] : [[`바닥에서 ${this.n(s.box.z0 - z)} ~ ${this.long(s.box.z1 - z)}`]]),
      ...(s.wall < 0 ? [] : [[`벽에서 앞면까지 ${this.long(s.box.v1)}`]]),
    ]);
  }
  /** 차례대로 놓을 것마다. 아직 재지 않았으면 빈 목록 */
  lines(): PutLine[] {
    if (!this.world) return [];
    const { lay } = this.world;
    const { order, rec } = this;
    return this.steps.map((step, n): PutLine => {
      const s = lay.spots[step.spot]!;
      const { key } = s.thing;
      const had = putOf(rec, s.thing);
      return { key, step: n + 1, name: this.name(key), where: this.where(step.spot), size: this.area(s.size), notes: [...(had?.gone?.length ? [mix`설치한 뒤 설계에서 달라졌거나 없어진 부품: ${F(had.gone.map((g) => timesText(...g)).join(', '))}`] : []), ...this.notesOf(step, order)], on: !!had, put: this.putting(key), spot: step.spot };
    });
  }
  /** 설치했다고 표시했지만 지금 놓을 것에 없는 것의 수 */
  get strays(): number {
    return this.world ? strayPuts(this.rec, this.world.lay.spots.map((s) => s.thing)).length : 0;
  }
  /** 무엇을 어떻게 보았는지 */
  private assumed(): Mixed[] {
    const { lay } = this.world!;
    const unsure = lay.roles.filter((r) => !r.sure).length;
    const units = lay.spots.filter((s) => s.thing.unit >= 0);
    const apart = units.filter((s) => s.wall < 0);
    const flat = this.rules.door.every(Boolean) ? units.filter((s) => !this.assembled(s.thing.unit)).length : 0;
    return [
      ...(unsure ? [[`벽인지 놓을 것인지 알 수 없는 것 ${fmtCount(unsure)}개를 벽이나 기둥으로 보았습니다. 「무엇으로 볼지」에서 고르세요.`]] : []),
      ...(lay.walls.some((w) => !w.real) ? [['모형에 벽이 없어 가구가 등을 댄 면을 벽으로 보았습니다. 두 면이 가까이에서 만나지 않는 쪽은 벽의 귀까지의 거리를 적지 않습니다.']] : []),
      ...(lay.floor.from === 'item' ? [['바닥을 그리지 않아 가장 낮은 가구의 밑을 바닥으로 보았습니다.']] : lay.floor.from === 'wall' ? [['바닥을 그리지 않아 벽의 밑을 바닥으로 보았습니다.']] : []),
      ...(apart.length && lay.walls.length ? [mix`벽에 등을 대지 않은 것: ${F(mixText(this.who(apart.map((s) => lay.spots.indexOf(s)))))}`] : []),
      ...(this.strays ? [[`설치했다고 표시했지만 지금 놓을 것에 없는 것 ${fmtCount(this.strays)}개`]] : []),
      ...(flat ? [[`부품으로 싸는 가구 ${fmtCount(flat)}개는 문에 드는지 보지 않았습니다.`]] : []),
    ];
  }
  private get sum(): Mixed {
    const { lay } = this.world!;
    const all = lay.spots.length;
    const left = this.lines().filter((x) => !x.on).length;
    return joinMixed([[`놓을 것 ${fmtCount(all)}개`], ...(lay.walls.length ? [[`가구를 댈 벽면 ${fmtCount(lay.walls.length)}곳`]] : []), ...(left < all ? [[left ? `설치할 것 ${fmtCount(left)}개 남음` : '모두 설치함']] : [])]);
  }

  // ───────────────────────── 그림 ─────────────────────────

  private shapes(): NonNullable<World['shapes']> {
    const { world, turn } = this;
    return (world!.shapes ??= pace(this.shaped(world!), () => turn === this.turn));
  }
  private *shaped({ lay, own }: World): Generator<void, { shapes: Shape[]; edges: Float64Array }> {
    const { d, furn, base } = this;
    const { meshes, lines } = d.scene;
    const all = new Map(Array.from({ length: meshes.length + lines.length }, (_, i) => [i, null] as const));
    const mm = mmPerSceneUnit(d.scene.units);
    const take = function* (this: InstallView, l: readonly number[]): Generator<void, { bodies: Float64Array[]; edges: Float64Array; silent: Float64Array }> {
      const some = l.map((i) => furn.aparts[i]!);
      const got = yield* gather(d, this.list!, all, some);
      const by = boxOf(d, some[0]!).min.map((v, c) => (v - base[c]!) * mm);
      const move = (a: Float64Array): Float64Array => a.map((v, k) => v + by[k % 3]!);
      return { bodies: got.bodies.map((b) => move(b.tris)), edges: move(got.edges), silent: move(got.silent) };
    }.bind(this);
    const shapes: Shape[] = [];
    for (const s of lay.spots) {
      const { bodies, edges, silent } = yield* take(own.get(s.thing.key)!);
      shapes.push(yield* shapeOf(bodies, edges, silent));
    }
    const walls: number[] = [];
    for (const r of lay.roles) {
      if (r.role !== 'wall') continue;
      const l = own.get(r.thing.key)!;
      for (const [k, p] of r.thing.parts.entries()) {
        // 바닥과 천장의 테두리는 벽이 아니다
        let [lo, hi] = [Infinity, -Infinity];
        for (let i = 2; i < p.tris.length; i += 3) [lo, hi] = [Math.min(lo, p.tris[i]!), Math.max(hi, p.tris[i]!)];
        if (hi - lo <= 500) continue;
        const { edges } = yield* take([l[k]!]);
        for (const v of edges) walls.push(v);
      }
    }
    return { shapes, edges: Float64Array.from(walls) };
  }
  /** 평면과 벽마다의 입면. 멈췄으면 null */
  async pictures(room: readonly [number, number], alive: () => boolean): Promise<{ name: Mixed; lay: Lay }[] | null> {
    const { world, per, turn } = this;
    const live = (): boolean => alive() && turn === this.turn;
    const got = world && (await this.shapes());
    if (!got || !live()) return null;
    const { lay } = world;
    const ask: LayAsk = { lay, ...got, names: lay.spots.map((s) => this.mark(s.thing.key)), room, n: (v, digits) => fmtNum(v, digits), per, rows: { floor: uiText(ROWS.floor), hung: uiText(ROWS.hung), over: uiText(ROWS.over) }, letter: letterOf };
    const out: { name: Mixed; lay: Lay }[] = [];
    const plan = await pace(planLay(ask), live);
    if (!plan) return null;
    out.push({ name: ['평면'], lay: plan });
    for (const k of lay.walls.keys()) {
      const l = await pace(wallLay(ask, k), live);
      if (!l) return null;
      out.push({ name: joinMixed([mix`벽 ${F(letterOf(k))}`, ['입면']]), lay: l });
    }
    return out;
  }

  // ───────────────────────── 고치기 ─────────────────────────

  private save(change: (r: InstallRules) => void, pin = false): Promise<void> {
    const next = structuredClone(this.rules);
    change(next);
    // 고른 것은 가구 번호와 부품으로 적는다: 고친 파일에서 번호가 밀리지 않게
    if (pin) this.furn.pin();
    return this.furn.remember(() => ({ install: plainInstall(next) ? undefined : next }));
  }
  private async move(key: string, by: 1 | -1): Promise<void> {
    const { lay } = this.world!;
    const l = this.order.map((i) => lay.spots[i]!.thing.key);
    const at = l.indexOf(key);
    [l[at], l[at + by]] = [l[at + by]!, l[at]!];
    this.said = [by < 0 ? '앞으로 옮겼습니다.' : '뒤로 옮겼습니다.'];
    await this.save((r) => { r.order = l; }, true);
    this.host.changed();
    this.draw(`${by < 0 ? 'up' : 'down'}-${key}`);
  }

  // ───────────────────────── 탭 ─────────────────────────

  render(host: HTMLElement): void {
    if (!this.list) return;
    this.body = h('div', { class: 'nest puts' });
    host.append(groupSection('설치도', this.body));
    this.draw();
  }
  private button(id: string, name: string, run: () => void, off = false, label?: string): HTMLButtonElement {
    const b = h('button', { class: 'mini-btn', type: 'button', 'data-put': id, disabled: off, ...(label ? { 'aria-label': label, 'data-i18n-keep': 'aria-label' } : {}) }, name);
    b.addEventListener('click', run);
    return b;
  }
  private draw(focus?: string): void {
    if (held(this, () => this.draw(focus))) return;
    const { body, world, list } = this;
    if (!body || !list) return;
    const old = document.activeElement;
    const at = focus ?? (old instanceof HTMLElement && body.contains(old) ? old.dataset.put : undefined);
    const about = hint('가구를 어느 벽 어디에 어떤 차례로 놓는지 벽마다의 도면과 표로 보입니다. 번호는 묶음 이름표에 적힌 가구 번호입니다.');
    if (!world) return body.replaceChildren(about, this.failed ? h('p', { class: 'nest-error', role: 'alert' }, this.failed) : h('p', { class: 'cmp-status', role: 'status' }, '놓을 자리를 재는 중…'));
    const { lay } = world;
    const { rules, bad } = this;
    const lines = this.lines();
    const comma = usesDecimalComma(document.documentElement.lang || 'ko');
    const digits = Math.ceil(1 + Math.log10(this.per));
    const field = (id: 'w' | 'h', k: 0 | 1, label: string): HTMLElement => {
      const x = h('input', { type: 'text', class: 'nest-input', 'data-put': id, inputmode: 'decimal', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '40', ...(this.typed[id] === undefined ? {} : { 'aria-invalid': 'true', 'aria-describedby': 'put-error' }) });
      x.value = this.typed[id] ?? (rules.door[k] ? num(rules.door[k] / this.per, digits, comma) : '');
      x.addEventListener('change', () => {
        const s = x.value.trim();
        const inch = ['in', 'ft', 'yd'].includes(this.unit);
        const mm = s ? nestLength('length', this.unit === 'mm' || !/^[\d.,\s]+$/.test(s) ? s : `${s} ${this.unit}`, inch ? 'in' : 'mm', comma) : 0;
        delete this.typed[id];
        if (mm === null || mm < 0) this.typed[id] = x.value;
        this.bad = Object.keys(this.typed).length ? WRONG : '';
        if (mm === null || mm < 0) return this.draw();
        void this.save((r) => { r.door[k] = mm; }).then(() => { this.host.changed(); this.draw(); });
      });
      return h('label', { class: 'nest-field' }, h('span', SKIP, `${uiText(label)}(${this.unit})`), x);
    };
    const paper = h('select', { class: 'nest-input', 'data-put': 'paper' }, ...Object.entries(PAPER_NAMES).map(([value, name]) => h('option', { value }, name)));
    paper.value = this.sheet;
    paper.addEventListener('change', () => savePaper(this.d.units, (this.paper = `${paper.value}${this.paper.endsWith('l') ? 'l' : 'p'}`)));
    const asks = lay.roles.filter((r) => r.thing.unit >= 0 || r.role !== 'skip' || !r.sure || rules.as.some(([k]) => k === r.thing.key));
    const pick = (r: Layout['roles'][number]): HTMLElement => {
      const { key } = r.thing;
      const el = h('select', { class: 'nest-input', 'data-put': `as-${key}` }, h('option', { value: '' }, '자동'), ...(Object.keys(ROLES) as Role[]).map((v) => h('option', { value: v }, ROLES[v])));
      el.value = rules.as.find(([k]) => k === key)?.[1] ?? '';
      el.addEventListener('change', () => void this.save((x) => { x.as = [...x.as.filter(([k]) => k !== key), ...(el.value ? [[key, el.value as Role] as const] : [])]; }, true).then(() => { this.regroup(); }));
      return h('label', { class: 'nest-field' }, h('span', SKIP, ...mixNodes(joinMixed([this.name(key), [F(this.area(r.size))], [r.sure ? ROLES[r.role] : '벽인지 알 수 없음']]))), el);
    };
    const fold = (id: string, title: string, open: boolean, ...kids: HTMLElement[]): HTMLElement => {
      const el = h('details', { class: 'nest-turns', open: this.folds[id] ?? open }, h('summary', { 'data-put': `fold-${id}` }, title), ...kids);
      el.addEventListener('toggle', () => { this.folds[id] = el.open; });
      return el;
    };
    // 새 그림이 다 될 때까지 앞의 것을 둔다: 비우면 그 아래의 차례가 위로 당겨져 누른 단추를 잃는다
    const pics = h('div', { class: 'put-pics', ...SKIP }, ...(body.querySelector('.put-pics')?.childNodes ?? []));
    body.replaceChildren(
      about,
      h('p', { class: 'cmp-status put-sum', role: 'status', ...SKIP }, ...mixNodes(this.sum)),
      h('p', { class: 'hint put-said', role: 'status', hidden: !this.said.length, ...SKIP }, ...mixNodes(this.said)),
      ...(this.assumed().length ? [h('ul', { class: 'nest-left put-notes', ...SKIP }, ...this.assumed().map((m) => h('li', {}, ...mixNodes(m))))] : []),
      h('div', { class: 'file-acts' }, this.button('print', '인쇄', () => void this.print(), !lay.spots.length), this.button('dxf', 'DXF 저장', () => void this.saveDxf(), !lay.spots.length), this.button('csv', 'CSV 받기', () => this.saveCsv(), !lay.spots.length), this.button('auto', '처음 차례로', () => { this.said = ['앱이 정한 차례로 돌렸습니다.']; void this.save((r) => { r.order = []; }).then(() => { this.host.changed(); this.draw('print'); }); }, !rules.order.length)),
      h('div', { class: 'nest-fields' }, field('w', 0, '드나드는 문의 폭'), field('h', 1, '드나드는 문의 높이'), h('label', { class: 'nest-field' }, h('span', {}, '종이'), paper)),
      h('p', { class: 'nest-error', id: 'put-error', role: 'alert', hidden: !bad }, bad),
      ...(asks.length ? [fold('as', `무엇으로 볼지(${fmtCount(asks.length)}개)`, asks.some((r) => !r.sure), hint('가구가 아닌 것을 벽으로 볼지, 함께 놓을 것으로 볼지 고릅니다. 고른 것은 이 브라우저에 파일마다 기억합니다.'), h('div', { class: 'nest-fields' }, ...asks.map(pick)))] : []),
      pics,
      h('h4', { class: 'nest-head' }, '놓는 차례'),
      ...(lines.length ? [h('ol', { class: 'put-lines', ...SKIP }, ...lines.map((x, i) => { const name = mixText(x.name); const say = (what: string): string => mixText(joinMixed([[F(name)], [what]])); return h('li', { class: x.on ? 'load-on' : '' }, h('p', { class: 'load-name' }, h('b', {}, fmtCount(x.step)), ' ', ...mixNodes(x.name), ...(x.on ? [h('small', {}, uiText('설치함'))] : [])), h('p', { class: 'hint' }, ...mixNodes(joinMixed([x.where, [F(x.size)]]))), ...x.notes.map((m) => h('p', { class: 'load-note' }, ...mixNodes(m))), h('div', { class: 'file-acts' }, this.button(`up-${x.key}`, uiText('앞으로 옮기기'), () => void this.move(x.key, -1), !i, say('앞으로 옮기기')), this.button(`down-${x.key}`, uiText('뒤로 옮기기'), () => void this.move(x.key, 1), i === lines.length - 1, say('뒤로 옮기기')))); }))] : [hint('놓을 가구가 없습니다.')]),
      hint('차례는 앞이나 옆으로 비킬 자리가 비어 있는지만 보고 정했습니다. 벽에 거는 것을 먼저, 얹는 것은 받칠 것 뒤에 둡니다. 벽의 힘과 앵커의 규격, 무게, 바닥의 기울기는 보지 않습니다.'),
      hint('드나드는 문은 가구의 가장 짧은 두 변과 견줍니다. 돌려 넣거나 복도에서 꺾는 것은 보지 않습니다.'),
      hint('DXF는 실제 크기이고 평면과 입면을 위에서부터 늘어놓습니다. 벽과 가구의 선은 도면층 VISIBLE, 평면에서 파선으로 그린 위쪽 가구는 HIDDEN, 치수선은 DIM, 글과 번호는 TEXT에 둡니다. 치수는 선과 글이라 CAD에서 도형을 고쳐도 따라 바뀌지 않습니다.'),
    );
    const land = at === undefined ? null : [...body.querySelectorAll<HTMLElement>('[data-put]')].find((x) => x.dataset.put === at);
    const to = (land as HTMLButtonElement | null)?.disabled ? land!.parentElement!.querySelector<HTMLElement>('button:not([disabled])') : land;
    if (to && document.activeElement !== to) to.focus({ preventScroll: true });
    if (focus) to?.scrollIntoView?.({ block: 'nearest' });
    void this.paint(pics);
  }
  private async paint(pics: HTMLElement): Promise<void> {
    try {
      const got = await this.pictures(SCREEN, () => pics.isConnected || pics === this.body?.querySelector('.put-pics'));
      if (got) pics.replaceChildren(...got.map(({ name, lay }) => h('figure', { class: 'put-pic' }, h('figcaption', {}, ...mixNodes(name)), h('div', { 'aria-hidden': 'true', html: laySvg(lay) }))));
    } catch (e) {
      console.error(e);
      pics.replaceChildren(h('p', { class: 'nest-error', role: 'alert' }, uiText('그림을 만들지 못했습니다')));
    }
  }

  // ───────────────────────── 종이 ─────────────────────────

  private get sheet(): Paper {
    return (Object.keys(PAPER_NAMES) as Paper[]).find((p) => this.paper.startsWith(p)) ?? 'a4';
  }
  private async print(): Promise<void> {
    const { sheet: paper, turn } = this;
    try {
      const got = await this.pictures(slotsOf(paper, 'l', 1)[0]!.size, () => turn === this.turn);
      if (!got) return;
      const site = this.furn.kept?.load?.site ?? '';
      const title: Title = { job: site, who: '', file: this.d.name, units: this.d.units };
      const pages = got.map(({ name, lay }, i) => ({ no: i + 1, name, scale: lay.scale, url: null, svg: h('div', { html: laySvg(lay) }).querySelector('svg')! }));
      const fold = folder(`${paper}l`);
      const [w, tall] = PAPERS[`${paper}l`]!;
      try {
        const seats = await this.host.niches?.('print-list print-table load-doc');
        const hangs = await this.host.hangs?.('print-list print-table load-doc');
        const drops = await this.host.drops?.('print-list print-table load-doc');
        if (turn !== this.turn) return;
        const front = [...fold.cut(this.table()), ...(seats ? fold.cut(seats) : []), ...(hangs ? fold.cut(hangs) : []), ...(drops ? fold.cut(drops) : [])].map((x) => h('section', { class: 'sheet-list is-l' }, x));
        const all = [...front, ...pages.map((x, i) => sheetPage({ paper, turn: 'l', per: 1, own: [x], title, page: front.length + i + 1, pages: front.length + pages.length }))];
        printPages(h('div', { class: 'print-sheet print-sheets print-puts', 'aria-hidden': 'true', ...SKIP, translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}\n${SHEET_CSS}`), ...all));
        const lost = got.reduce((n, x) => n + x.lay.lost, 0);
        this.said = joinMixed([[`모두 ${fmtCount(all.length)}쪽`], ...(lost ? [[`자리가 없어 도면에 적지 못한 치수 ${fmtCount(lost)}개`]] : [])]);
      } finally {
        fold.drop();
      }
      this.furn.pin();
      this.host.out();
      this.draw();
    } catch (e) {
      console.error(e);
      this.said = ['그림을 만들지 못했습니다'];
      this.draw();
    }
  }
  /** 609차: 놓을 것이 없다(재기 전에는 모른다) */
  get empty(): boolean {
    return this.world?.lay.spots.length === 0;
  }
  /** 609차: 고른 것과 차례, 설치한 표시, 현장의 이름. 달라지면 만들던 쪽과 맞지 않는다 */
  get sign(): string {
    const { kept } = this.furn;
    return JSON.stringify([kept?.install, kept?.load, this.rec?.loads.map((x) => [x.kind, x.unit, x.goods])]);
  }
  /** 609차: 작업 묶음에 넣을 쪽들: 차례의 표, 평면, 벽마다의 입면. 펴지 않았어도 잰다. 놓을 것이 없으면 빈 목록, 멈췄으면 null */
  async pack(paper: string, alive: () => boolean): Promise<HTMLElement[] | null> {
    const [w, tall] = PAPERS[paper]!;
    const comma = usesDecimalComma(document.documentElement.lang || 'ko');
    for (;;) {
      const { turn } = this;
      const live = (): boolean => alive() && turn === this.turn;
      const ok = await this.ready();
      if (!alive()) return null;
      // 그사이 가구를 다시 나눴거나 고른 것이 바뀌었으면 처음부터
      if (turn !== this.turn) continue;
      if (!ok) throw new Error(FAILED);
      if (this.empty) return [];
      const got = await this.pictures([w - 2 * MARGIN, tall - 2 * MARGIN - PACK_HEAD], live);
      const page = ({ name, lay }: { name: Mixed; lay: Lay }): HTMLElement => {
        const title = h('h1', {}, ...mixNodes(joinMixed([['설치도'], name, mix`축척 ${scaleName(lay.scale, comma)}`])));
        const lost = lay.lost ? h('p', {}, ...mixNodes([`자리가 없어 도면에 적지 못한 치수 ${fmtCount(lay.lost)}개`])) : null;
        return h('div', { class: 'print-steps' }, h('section', { class: 'step-doc' }, title, h('div', { class: 'step-fig', html: laySvg(lay) }), lost));
      };
      const seats = got && (await this.host.niches?.('print-list print-table load-doc'));
      const hangs = got && (await this.host.hangs?.('print-list print-table load-doc'));
      const drops = got && (await this.host.drops?.('print-list print-table load-doc'));
      if (got && turn === this.turn) return [this.table(), ...(seats ? [seats] : []), ...(hangs ? [hangs] : []), ...(drops ? [drops] : []), ...got.map(page)];
      if (!alive()) return null;
    }
  }

  // ───────────────────────── 609차: CSV와 DXF ─────────────────────────

  /** 놓는 차례의 표. 자리는 저마다의 칸에 수로 적는다. 벽에서 떨어진 것은 네 쪽의 거리를 「놓는 자리」의 글에 */
  csv(): string {
    const { lay } = this.world!;
    const comma = usesDecimalComma(document.documentElement.lang || 'ko');
    const digits = Math.ceil(1 + Math.log10(this.per));
    const len = (mm: number): string => num(mm / this.per, digits, comma);
    const { z } = lay.floor;
    return table(
      ['차례', '놓을 것', '벽', '놓는 법', '왼쪽 귀에서', '벽의 왼쪽 끝에서', '바닥에서 밑면까지', '바닥에서 윗면까지', '벽에서 앞면까지', '폭', '깊이', '높이', '단위', '놓는 자리', '살필 것', '설치함'],
      this.lines().map((x) => {
        const s = lay.spots[x.spot]!;
        const from = this.fromOf(x.spot);
        return [
          String(x.step),
          text(mixText(x.name)),
          text(s.wall < 0 ? '' : letterOf(s.wall)),
          text(uiText(s.how === 'side' ? '가구에 붙음' : ROWS[s.how])),
          from?.corner ? len(from.at) : '',
          from && !from.corner ? len(from.at) : '',
          len(s.box.z0 - z),
          len(s.box.z1 - z),
          s.wall < 0 ? '' : len(s.box.v1),
          ...s.size.map(len),
          text(this.unit),
          text(mixText(x.where)),
          text(x.notes.map(mixText).join(' / ')),
          x.on ? '1' : '',
        ];
      }),
      comma,
    );
  }
  private saveCsv(): void {
    const name = nameOf(this.d.name, '-install.csv');
    save(this.csv(), name);
    this.saved(name, 'csv');
  }
  private async saveDxf(): Promise<void> {
    const { turn } = this;
    const live = (): boolean => turn === this.turn;
    try {
      const got = await this.pictures(DXF_ROOM, live);
      if (!got) return;
      const { unit } = this.list!;
      const { loops, texts, size, dash } = puttingDxf(got.map(({ name, lay }) => ({ name: mixText(name), lay })), unit === 'in' ? 25.4 : 1);
      const dxf = await pace(dxfSteps(loops, size, unit, texts, dash), live);
      if (dxf === undefined) return;
      const name = nameOf(this.d.name, '-install.dxf');
      downloadBlob(new Blob([dxf], { type: MESH_MIME.dxf }), name);
      const lost = got.reduce((n, x) => n + x.lay.lost, 0);
      this.saved(name, 'dxf', lost ? [[`자리가 없어 도면에 적지 못한 치수 ${fmtCount(lost)}개`]] : []);
    } catch (e) {
      console.error(e);
      this.said = ['DXF를 만들지 못했습니다.'];
      this.draw();
    }
  }
  private saved(name: string, format: 'dxf' | 'csv', more: Mixed[] = []): void {
    this.said = joinMixed([[F(name)], ...more]);
    this.furn.pin();
    this.host.out();
    this.host.track(format);
    this.draw();
  }
  /** 놓는 차례의 표 */
  private table(): HTMLElement {
    const p = (m: Mixed, cls = ''): HTMLElement => h('p', cls ? { class: cls } : {}, ...mixNodes(m));
    const td = (cls: string, ...kids: (Node | string)[]): HTMLElement => h('td', cls ? { class: cls } : {}, ...kids);
    const date = new Date().toLocaleDateString(document.documentElement.lang || undefined);
    const site = this.furn.kept?.load?.site ?? '';
    return h(
      'div',
      { class: 'print-list print-table load-doc' },
      h('h1', {}, uiText('설치도')),
      ...(site ? [p([F(site)])] : []),
      h('p', { class: 'draw-doc' }, ...mixNodes([F(this.d.name)]), ` · ${date}`),
      p(this.sum),
      h('table', {}, h('thead', {}, h('tr', {}, ...['차례', '놓을 것', '놓는 자리', '폭 × 깊이 × 높이', '설치함'].map((x) => h('th', {}, uiText(x))))), h('tbody', {}, ...this.lines().map((x) => h('tr', {}, td('', fmtCount(x.step)), td('is-name', h('b', {}, ...mixNodes(x.name)), ...x.notes.map((m) => p(m, 'draw-how'))), td('is-name', ...mixNodes(x.where)), td('is-size', x.size), td('load-tick', h('span', {}, x.on ? '✓' : '')))))),
      ...this.assumed().map((m) => p(m, 'draw-how')),
      p(['검은 번호는 가구 번호이고, 흰 번호는 어느 가구에도 들지 않은 부품의 번호입니다. 파선은 위에 있는 가구입니다.'], 'draw-how'),
      p(['차례는 비킬 자리가 비어 있는지만 보고 정한 것입니다. 벽의 힘과 앵커의 규격, 무게, 바닥의 기울기는 보지 않았습니다. 놓기 전에 현장에서 다시 재세요.'], 'draw-how'),
    );
  }
}
