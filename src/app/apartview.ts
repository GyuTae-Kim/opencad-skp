/**
 * 589차: 「판 부품」 탭의 「조립 그림」(누를 때 받는 조각) — 3D 보기의 부품마다 목록과 같은 번호를 붙이고, 막대 하나로 조립한 방향으로 떨어뜨려 보고, 그 그림과 번호 · 이름 · 크기 · 개수의 표를 인쇄한다.
 * 자른 판을 들고 온 사람이 그 번호가 가구의 어디인지 보는 데 쓴다. 전에는 목록의 줄을 하나씩 눌러 보는 것뿐이었다.
 *
 * - 떨어뜨리는 셈은 convert/unmake.ts, 번호를 놓을 자리는 apartmarks.ts, 부품마다의 그물은 apartmesh.ts
 * - 문서는 바꾸지 않는다. 떨어뜨리는 동안 문서의 형상을 가리고 부품마다의 사본을 옮겨 그린다. 0으로 돌리거나 접으면 사본을 빼고 가린 것을 되돌린다. 저장(GLB · STL 등)과 목록 · DXF는 늘 모형 그대로다
 * - 떨어뜨리는 동안: 목록에 없는 것(글 · 치수 · 보조선, 고르지 않은 것)은 보이지 않는다. 모형 전체를 자르는 단면은 화면에 놓인 자리에서 자르고, 그룹 안의 단면은 자르지 않는다. 그림 저장에는 보이는 그대로 담긴다
 * - 재는 동안과 앞 판을 견주는 동안은 제자리에 둔다: 떨어진 거리를 모형의 치수로 읽지 않게. 끝나면 다시 떨어뜨린다
 * - 590차: 같은 부품이 여럿이면 몇째인지까지 붙이게 고를 수 있다(「4-3」 — 이름표의 「4 3/6」과 같은 부품). 길어서 자리를 더 쓰므로 처음에는 끈다
 * - 592차: 모형에 가구가 여럿이면(furnview.ts) 하나만 골라 볼 수 있다. 그 가구의 사본만 보이고 그 안에서만 떨어뜨린다: 나란히 붙은 장들을 한 가구처럼 떼지 않는다.
 *   작업 묶음에는 가구마다의 쪽을 차례로 찍어 넣고(packs), 어느 것이 몇 번 가구인지의 그림을 앞에 둔다. 찍는 동안 이 묶음의 칸은 잠근다
 * - 615차: 크기를 바꿔 지은 가구(resizeview.ts)도 그린다. 3D 보기에는 처음 모형이 있으므로, 펴 둔 동안 그것을 가리고 지은 가구의 사본을 제자리에 둔다
 * - 번호를 누르면 목록의 그 줄로 간다. 카메라를 돌리는 동안에는 놓은 번호를 따라 옮기기만 하고, 멈추면 어느 것이 가렸는지 다시 본다
 */
import type { Box3, CameraState, IndexRange, Viewer3d } from 'opencad-viewer3d';
import { projectToScreen, type ViewFrame } from 'opencad-viewer3d/camera';
import type { Pick3d } from 'opencad-viewer3d/types';
import { part, type Unmade, unmake } from '../convert/unmake';
import { markSize, type Mark, placeMarks, Room, type Spot, spotsOf, type Want } from './apartmarks';
import { type Apart, boxOf, type Copy, copiesOf, pace, pieceOf, within } from './apartmesh';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { printPages } from './exporter';
import { fileText as F, mix, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { type FurnView, type Kind, kindName, type Unit, unitOptions } from './furnview';
import { mixNodes, uiText } from './i18n';
import { svgEl, type Overlay } from './overlay';
import { folder } from './packlay';
import { groupSection, hint } from './panel';
import { loadPaper, savePaper } from './paperstore';
import { creases } from './plateglow';
import { noOf } from './partno';
import { names } from './platetext';
import { MARGIN, PAPERS } from './printscale';
import type { PlateList } from './protocol';
import { mmPerSceneUnit, plainUnit } from './units';

type V3 = [number, number, number];
export interface ApartHost {
  viewer(): Viewer3d | null;
  overlay(): Overlay | null;
  /** 항목 보이기를 다시 맞춘다(그 끝에 cover를 부른다) */
  refresh(): void;
  /** 고른 것의 강조를 다시 칠한다 */
  relight(): void;
  fly(to: CameraState): void;
  camera(box: Box3): CameraState | null;
  /** 3D 보기의 테마를 화면의 것으로 되돌린다(인쇄할 그림을 밝게 찍은 뒤) */
  theme(): void;
  /** 떨어뜨릴 수 없는 까닭 */
  why(): string | null;
  /** 594차: 부품 번호를 적은 종이를 인쇄했다 */
  out?(): void;
  /** 615차: 3D 보기에 놓인 문서. 이 묶음의 문서와 다르면(크기를 바꿔 지은 가구) 펴 둔 동안 늘 사본만 보인다 */
  stage?: SkpDoc;
  /** 617차: 보관한 장으로 지은 부엌이라 처음 모형의 자리에 있지 않다: 펴면 화면에 맞춘다 */
  fit?: true;
}

const KEY = 'apart';
/** 카메라가 이만큼 멈춘 뒤 가렸는지 본다(ms) */
const SETTLE = 160;
/** 화면의 번호 글자 크기(CSS 화소)와 종이의 것(mm) */
const [PX, PRINT_MM] = [12, 3.1];
/** 부품 하나에서 가렸는지 볼 점의 수 */
const LOOKS = 10;
const INK = '#1d2530';
/** 표를 둘로 나눠 나란히 놓는 줄 수 */
const SPLIT = 14;

const FAILED = '떨어뜨릴 방향을 정하지 못했습니다.';

const near = (a: CameraState, b: CameraState): boolean => {
  const s = 1e-3 * Math.max(1e-9, b.distance);
  return a.target.every((v, i) => Math.abs(v - b.target[i]!) < s) && Math.abs(a.distance - b.distance) < s && Math.abs(a.yaw - b.yaw) < 1e-3 && Math.abs(a.pitch - b.pitch) < 1e-3;
};

/** 부품마다: 목록의 줄, 상자, 번호를 놓을 만한 점들(장면 좌표) */
interface Held {
  a: Apart;
  box: Box3;
  spots: Spot[];
}
/** 부품 하나에서 가리지 않은 점들과, 붙일 번호 */
interface Look {
  piece: number;
  spots: V3[];
  want: Want;
}
/** 592차: 종이의 쪽 하나에 무엇을. kind: 그 가구만(없으면 모두), all: 부품 번호 대신 가구 번호를 붙이고 가구의 표를 */
export interface Shot {
  kind?: Kind;
  all?: readonly Unit[];
}
/** 놓은 번호와 그것이 붙은 점, 거기서 비킨 만큼 */
interface Shown {
  piece: number;
  text: string;
  at: V3;
  dx: number;
  dy: number;
  lead: boolean;
  g: SVGGElement;
  /** 지금 그린 상자 */
  box: { x: number; y: number; w: number; h: number } | null;
}

export class ApartView {
  private list: PlateList | null = null;
  private held: Held[] = [];
  private plan: Unmade | null = null;
  /** 셈이나 사본 만들기를 멈추는 표: 바뀌면 앞의 것은 그만둔다 */
  private turn = 0;
  private copies: Copy[] = [];
  private byId = new Map<string, Copy>();
  /** 셈이나 그림을 마치지 못했다(메모리 등) */
  private failed = '';
  /** 사본을 만드는 중 */
  private raising: Promise<void> | null = null;
  /** 떨어뜨리는 동안(문서의 형상을 가렸다) */
  raised = false;
  private t = 0;
  private numbers = true;
  private each = false;
  /** 592차: 보는 가구. null이면 모두 함께 */
  private unit: Unit | null = null;
  /** 작업 묶음이 쪽을 찍는 동안 */
  private lent = false;
  private opened = false;
  private paper: string;
  private before: CameraState | null = null;
  private gone: CameraState | null = null;
  // ── 번호 ──
  private g: SVGGElement | null = null;
  private shown: Shown[] = [];
  private seen = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private looked = -1;
  /** 가렸거나 자리가 없어 붙이지 못한 부품 수 */
  private missed = 0;
  /** 지금 줄 */
  private row = -1;
  /** 강조하는 것: 사본마다의 삼각형 구간 */
  private lit: [Copy, IndexRange[]][] = [];
  private body: HTMLElement | null = null;

  constructor(
    private readonly host: ApartHost,
    private readonly d: SkpDoc,
    private readonly furn: FurnView,
  ) {
    this.paper = loadPaper(d.units);
  }

  private get mm(): number {
    return mmPerSceneUnit(this.d.scene.units);
  }
  /** 3D 보기에 놓인 것이 이 묶음의 문서가 아니다 */
  private get guest(): boolean {
    return !!this.host.stage && this.host.stage !== this.d;
  }

  /** 목록이 바뀌었다. 접힌 채로 돌아간다 */
  set(list: PlateList | null): void {
    this.close();
    this.list = list;
    this.held = [];
    this.plan = null;
    this.unit = null;
    this.failed = '';
  }
  /** 592차: 가구를 나눈 것이 달라졌다. 보던 가구가 없어졌으면 모두 함께로 */
  regroup(): void {
    const { unit } = this;
    const now = unit && (this.furn.units.find((u) => u.no === unit.no) ?? null);
    // 찍는 중이면 멈추게만 한다. 뒤처리가 다시 부른다(packs)
    if (this.lent) this.turn++;
    else if (now !== unit) this.see(now);
    else this.tell();
  }
  /** 다른 가구를 본다: 떼어 놓은 것을 되돌리고 처음부터. 펴 두었으면 그 가구를 화면에 맞춘다(fit) */
  private see(unit: Unit | null, fit = !!unit): void {
    this.turn++;
    this.raising = null;
    this.lower();
    this.unit = unit;
    this.held = [];
    this.plan = null;
    if (!this.opened) return;
    this.erase();
    const { turn } = this;
    this.run(this.think().then(() => (turn === this.turn ? this.settle(fit) : undefined)), FAILED);
  }

  /** 폈다: 번호를 붙이고 떨어뜨릴 방향을 정하기 시작한다 */
  open(): void {
    if (this.opened || !this.list) return;
    this.opened = true;
    this.run(this.think(), FAILED);
  }
  /** 기다리지 않고 부른 일이 실패하면 제자리로 돌리고 까닭을 알린다 */
  private run(job: Promise<void>, said: string): void {
    job.catch((e: unknown) => {
      console.error(e);
      this.failed = said;
      this.lower();
      this.tell();
    });
  }
  /** 접었다: 처음 보기로 */
  close(): void {
    this.turn++;
    this.opened = false;
    this.t = 0;
    this.raising = null;
    this.lower();
    this.erase();
  }
  /** 다른 문서를 연다: 장면을 새로 올리니 3D는 그대로 둔다 */
  forget(): void {
    this.turn++;
    this.raised = this.opened = false;
    this.veil();
    this.copies = [];
    this.byId.clear();
    this.erase();
    this.list = null;
  }

  // ───────────────────────── 떨어뜨리기 ─────────────────────────

  /** 부품들을 떼어 번호를 놓을 점을 고른다 */
  private *holding(): Generator<void, true> {
    const { d, mm } = this;
    if (this.held.length) return true;
    const held: Held[] = [];
    const { aparts } = this.furn;
    for (const a of this.unit ? this.unit.own.map((i) => aparts[i]!) : aparts) {
      const box = boxOf(d, a);
      const base = box.min;
      held.push({ a, box, spots: a.row < 0 ? [] : spotsOf(pieceOf(d, a, base).tris).map((s) => ({ ...s, p: s.p.map((v, c) => v / mm + base[c]!) as V3 })) });
      yield;
    }
    this.held = held;
    return true;
  }
  /** 번호를 놓고, 떨어뜨릴 방향을 정한다 */
  private *steps(): Generator<void, true> {
    const { d } = this;
    yield* this.holding();
    this.draw();
    if (this.plan) return true;
    const v = this.host.viewer();
    const { meshes } = d.scene;
    const base = this.held[0]?.box.min ?? [0, 0, 0];
    const shown = (item: number): boolean => !v || this.guest || v.isVisible(meshes[item]!.id);
    this.plan = yield* unmake(this.held.map(({ a }) => pieceOf(d, a, base, shown)));
    return true;
  }
  private async think(): Promise<void> {
    const turn = this.turn;
    this.failed = '';
    await this.furn.ready();
    if (turn !== this.turn || !(await pace(this.steps(), () => turn === this.turn))) return;
    this.tell();
    await this.sync();
    if (this.host.fit && turn === this.turn) await this.settle(true);
  }

  /** 진행에서 그 부품이 옮겨 간 거리(장면 단위) */
  private off(piece: number): V3 {
    return this.raised && this.plan ? (part(this.plan.moves[piece]!, this.plan.phases, this.t).map((v) => v / this.mm) as V3) : [0, 0, 0];
  }
  /** 재기나 견주기를 켜거나 껐다 */
  hold(): void {
    this.tell();
    this.run(this.sync(), FAILED);
  }
  /** 막대와 까닭(재는 중 등)에 맞춘다 */
  async sync(): Promise<void> {
    // 가구 하나를 볼 때는 제자리에서도 그 사본만 둔다(곁의 것을 가린다)
    const on = this.opened && !!this.plan && (this.t > 0 || !!this.unit || this.guest) && !this.host.why();
    if (on && !this.raised) return this.raise();
    if (!on && this.raised) this.lower();
    else if (on) this.move();
  }
  private move(): void {
    const v = this.host.viewer();
    if (!v || !this.raised) return;
    const at = new Map<number, Float64Array>();
    v.setItemMatrices(this.copies.map((c) => {
      let m = at.get(c.piece);
      if (!m) at.set(c.piece, (m = Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...this.off(c.piece), 1)));
      return [c.mesh.id, m] as const;
    }));
    this.glow();
    this.host.overlay()?.invalidate();
  }
  /** 사본을 더하고(조금씩 나눠) 문서의 형상을 가린다. 다 더할 때까지 사본은 제자리에 겹쳐 있어 보이는 것이 같다 */
  private raise(): Promise<void> {
    const turn = this.turn;
    const v = this.host.viewer();
    if (!v) return Promise.resolve();
    if (this.raising) return this.raising;
    const job = (async () => {
      if (!(await pace(this.copying(v), () => turn === this.turn))) return;
      this.raised = true;
      this.veil();
      this.host.refresh();
      this.move();
      this.host.relight();
    })().finally(() => {
      if (this.raising === job) this.raising = null;
    });
    return (this.raising = job);
  }
  private *copying(v: Viewer3d): Generator<void, true> {
    const s = this.d.scene;
    const shown = (item: number): boolean => this.guest || v.isVisible((s.meshes[item] ?? s.lines[item - s.meshes.length]!).id);
    for (const [piece, { a }] of this.held.entries()) {
      for (const c of copiesOf(this.d, a, piece, shown)) {
        this.copies.push(c);
        this.byId.set(c.mesh.id, c);
        v.setMesh(c.mesh);
      }
      yield;
    }
    return true;
  }
  /** 사본을 빼고 가린 것을 되돌린다 */
  private lower(): void {
    const v = this.host.viewer();
    const was = this.raised;
    this.raised = false;
    this.veil();
    for (const c of this.copies) v?.removeMesh(c.mesh.id);
    this.copies = [];
    this.byId.clear();
    this.lit = [];
    if (!was) return;
    this.host.refresh();
    this.host.relight();
    this.host.overlay()?.invalidate();
    if (v && this.before && this.gone && near(v.getCamera(), this.gone)) this.host.fly(this.before);
    this.before = this.gone = null;
  }

  /** 제자리의 것을 가리키는 덧그림(안내선, 붙는 자리와 각재의 면 이름, 앞 판과 달라진 자리)은 떨어뜨린 동안 감춘다(styles.css) */
  private veil(): void {
    this.host.overlay()?.el.classList.toggle('is-apart', this.raised);
  }
  /** 문서의 보이기를 맞출 때(app.ts refreshItemVisibility): 숨긴 것은 사본도 숨기고, 문서의 형상은 모두 가린다. hidden: 항목마다 숨긴 구간 */
  cover(hidden: ReadonlyMap<number, readonly IndexRange[]>): void {
    const v = this.host.viewer();
    if (!v || !this.raised) return;
    const s = this.d.scene;
    const looks = this.guest ? [] : this.copies.map((c) => {
      const id = s.meshes[c.item]!.id;
      v.setItemVisible(c.mesh.id, v.isVisible(id));
      const gone = within(c, hidden.get(c.item) ?? []);
      v.setHiddenRanges(c.mesh.id, gone.length ? { prims: gone, edges: gone.length === 1 && gone[0]!.count === c.tris.length ? [{ start: 0, count: (c.mesh.edges?.length ?? 0) / 6 }] : [] } : null);
      // 태그 색으로 칠한 것 등
      return [c.mesh.id, { color: v.itemLook(id)?.color ?? null }] as const;
    });
    v.setItemLooks(looks);
    const all = (this.host.stage ?? this.d).scene;
    for (const x of [...all.meshes, ...all.lines, ...(all.points ?? [])]) v.setItemVisible(x.id, false);
  }

  /** 막대를 놓았다: 0이면 사본을 빼고, 화면 밖으로 나갔으면 다 보이게 맞춘다. fit: 나가지 않았어도 */
  private async settle(fit = false): Promise<void> {
    if (!this.t && !this.unit && !this.guest) {
      if (this.raised) this.lower();
      return;
    }
    await this.sync();
    const [v, f] = [this.host.viewer(), this.host.overlay()?.frame()];
    if (!v || !f || !this.raised) return;
    let out = fit;
    const all = this.around((p) => {
      const s = projectToScreen(f, p);
      out ||= !s || s[0] < 0 || s[1] < 0 || s[0] > f.width || s[1] > f.height;
    });
    const to = out ? this.host.camera(all) : null;
    if (!to) return;
    this.before ??= v.getCamera();
    this.gone = to;
    this.host.fly(to);
  }

  /** 지금 놓인 부품들을 두른 상자. see: 그 모퉁이마다 */
  private around(see: (p: number[]) => void = () => {}): Box3 {
    const all: Box3 = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    this.held.forEach(({ box }, i) => {
      const o = this.off(i);
      for (let k = 0; k < 8; k++) {
        const p = [0, 1, 2].map((c) => (k & (1 << c) ? box.max : box.min)[c]! + o[c]!);
        for (let c = 0; c < 3; c++) {
          all.min[c] = Math.min(all.min[c]!, p[c]!);
          all.max[c] = Math.max(all.max[c]!, p[c]!);
        }
        see(p);
      }
    });
    return all;
  }

  // ───────────────────────── 고르기와 강조 ─────────────────────────

  /** 사본을 고른 것을 문서에서 고른 것으로 */
  home(p: Pick3d): Pick3d | null {
    const c = this.byId.get(p.id);
    if (!c || p.section) return null;
    const o = this.off(c.piece);
    const tri = c.tris[p.kind === 'edge' ? 0 : (p.raw ?? p.index)] ?? c.tris[0]!;
    return { ...p, kind: 'mesh', id: this.d.scene.meshes[c.item]!.id, index: tri, raw: tri, point: p.point.map((v, k) => v - o[k]!) as V3 };
  }
  /** 떨어뜨리는 동안의 강조: 문서의 항목과 구간 → 사본의 것 */
  light(ids: readonly string[], ranges: ReadonlyMap<string, readonly IndexRange[]> | null): void {
    const v = this.host.viewer();
    if (!v || !this.raised) return;
    const whole = new Set(ids);
    const { meshes } = this.d.scene;
    this.lit = this.copies.flatMap((c): [Copy, IndexRange[]][] => {
      const id = meshes[c.item]!.id;
      const l = whole.has(id) ? [{ start: 0, count: c.tris.length }] : within(c, ranges?.get(id) ?? []);
      return l.length && v.isVisible(c.mesh.id) ? [[c, l]] : [];
    });
    v.highlight(null);
    v.highlightRanges(this.lit.length ? new Map(this.lit.map(([c, l]) => [c.mesh.id, l])) : null);
    this.glow();
  }
  /** 강조한 것의 모서리를 비치는 선으로. 옮긴 만큼 따라간다 */
  private glow(): void {
    const v = this.host.viewer();
    if (!v) return;
    const by = new Map<number, [Copy['mesh'], IndexRange[]][]>();
    for (const [c, l] of this.lit) by.set(c.piece, [...(by.get(c.piece) ?? []), [c.mesh, l]]);
    const sets = [...by].flatMap(([piece, l]) => {
      const e = creases(l);
      return e ? [{ e, o: this.off(piece) }] : [];
    });
    const origin = sets[0]?.e.origin ?? [0, 0, 0];
    const positions = new Float32Array(sets.reduce((n, { e }) => n + e.positions.length, 0));
    let k = 0;
    for (const { e, o } of sets) {
      const at = [0, 1, 2].map((c) => (e.origin?.[c] ?? 0) - origin[c]! + o[c]!);
      e.positions.forEach((x, i) => (positions[k++] = x + at[i % 3]!));
    }
    v.setHighlightSegments(positions.length ? positions : null, { width: 2, hidden: 0.5, origin });
  }
  /** 강조한 것을 두른 상자(고른 것에 맞춰 보기) */
  where(): Box3 | null {
    if (!this.raised || !this.lit.length) return null;
    const all: Box3 = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (const [{ piece }] of this.lit) {
      const [{ box }, o] = [this.held[piece]!, this.off(piece)];
      for (let c = 0; c < 3; c++) {
        all.min[c] = Math.min(all.min[c]!, box.min[c]! + o[c]!);
        all.max[c] = Math.max(all.max[c]!, box.max[c]! + o[c]!);
      }
    }
    return all;
  }
  /** 지금 줄의 번호를 다르게 칠한다 */
  mark(row: number): void {
    this.row = row;
    for (const s of this.shown) this.tint(s);
  }

  // ───────────────────────── 번호 ─────────────────────────

  private draw(): void {
    const o = this.host.overlay();
    if (!o || !this.opened || !this.numbers || this.lent) return this.erase();
    if (!this.g) o.svg.append((this.g = svgEl('g', { class: 'apart-marks' })));
    this.seen = '';
    o.set(KEY, (f) => this.paint(f));
  }
  private erase(): void {
    clearTimeout(this.timer);
    this.looked++;
    this.g?.remove();
    this.g = null;
    this.shown = [];
    this.seen = '';
    this.missed = 0;
    this.host.overlay()?.set(KEY, null);
    this.tell();
  }
  /** 부품에 붙이는 글: 목록의 번호, 몇째인지까지 고르면 「4-3」 */
  private text({ row, nth }: Apart): string {
    return `${noOf(this.list!.rows, row)}${this.each && this.list!.rows[row]!.count > 1 ? `-${nth + 1}` : ''}`;
  }
  /** 그 부품의 점이 지금 화면의 어디인가 */
  private seat(f: ViewFrame, piece: number, p: V3): [number, number] | null {
    const o = this.off(piece);
    const s = projectToScreen(f, [p[0] + o[0], p[1] + o[1], p[2] + o[2]]);
    return s && Number.isFinite(s[0]) && Number.isFinite(s[1]) ? [s[0], s[1]] : null;
  }
  /** 이것이 그대로면 번호를 놓은 자리도 그대로다 */
  private state(v: Viewer3d, f: ViewFrame): string {
    return JSON.stringify([v.getCamera(), f.width, f.height, this.t, this.raised, v.visibilityVersion]);
  }
  private paint(f: ViewFrame): void {
    const v = this.host.viewer();
    if (!v || !this.g) return;
    const seen = this.state(v, f);
    if (seen !== this.seen) {
      this.seen = seen;
      this.looked++;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.run(this.look(), FAILED), SETTLE);
    }
    const room = new Room(4 * PX, f.width, f.height);
    for (const s of this.shown) {
      const at = this.seat(f, s.piece, s.at);
      const [w, tall] = markSize(s.text, PX);
      const [x, y] = at ? [at[0] + s.dx, at[1] + s.dy] : [0, 0];
      const on = !!at && room.free(x, y, w, tall);
      s.g.setAttribute('visibility', on ? 'visible' : 'hidden');
      s.box = on ? { x, y, w, h: tall } : null;
      if (!on) continue;
      room.put(x, y, w, tall);
      s.g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    }
  }
  /** 부품마다 가리지 않은 점(셋까지) */
  private *sights(f: ViewFrame): Generator<void, Look[]> {
    const v = this.host.viewer()!;
    const { eye, basis } = f;
    const deep = (p: readonly number[]): number => -((p[0]! - eye[0]) * basis.back[0] + (p[1]! - eye[1]) * basis.back[1] + (p[2]! - eye[2]) * basis.back[2]);
    const out: Look[] = [];
    for (const [piece, { a, spots }] of this.held.entries()) {
      if (a.row < 0) continue;
      const o = this.off(piece);
      const list = spots.map(({ p, n, area }) => {
        const q: V3 = [p[0] + o[0], p[1] + o[1], p[2] + o[2]];
        const way = f.projection === 'perspective' ? [q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]] : basis.back.map((x) => -x);
        const l = Math.hypot(way[0]!, way[1]!, way[2]!) || 1;
        const cos = -(way[0]! * n[0] + way[1]! * n[1] + way[2]! * n[2]) / l;
        return { p, q, cos, size: (area * Math.abs(cos)) / (f.projection === 'perspective' ? (l * this.mm) ** 2 : 1) };
      }).filter((s) => Math.abs(s.cos) > 0.03);
      // 뒤집힌 면도 있으므로 뒤를 보는 면은 버리지 않고 나중에
      list.sort((x, y) => +(y.cos > 0) - +(x.cos > 0) || y.size - x.size);
      const [at, own]: [[number, number][], V3[]] = [[], []];
      for (const { p, q } of list.slice(0, LOOKS)) {
        const s = projectToScreen(f, q);
        if (!s || s[0] < 0 || s[1] < 0 || s[0] > f.width || s[1] > f.height) continue;
        const hit = v.pick(s[0], s[1]);
        yield;
        // 그 자리에 바로 그 면이 보이나: 앞에 다른 것이 있어도, 단면으로 잘려 나갔어도 아니다
        if (!hit || hit.section || Math.abs(deep(hit.point) - deep(q)) > 2 / this.mm + 2e-3 * Math.abs(deep(q))) continue;
        own.push(p);
        at.push([s[0], s[1]]);
        if (own.length === 3) break;
      }
      out.push({ piece, spots: own, want: { text: this.text(a), at, size: list[0]?.size ?? 0 } });
    }
    return out;
  }
  /** 카메라가 멈췄다: 가린 것을 가리고 번호를 다시 놓는다. 많으면 나눠 돌고, 그사이 카메라가 움직이면 그만둔다 */
  private async look(): Promise<void> {
    const o = this.host.overlay();
    const f = o?.frame();
    if (!o || !f || !this.g) return;
    const turn = this.looked;
    const list = await pace(this.sights(f), () => turn === this.looked && !!this.g);
    if (!list) return;
    const marks = placeMarks(list.map((x) => x.want), PX, f.width, f.height, this.taken());
    this.missed = list.length - marks.length;
    this.shown = marks.map((m) => {
      const { piece, spots, want } = list[m.of]!;
      const g = svgEl('g', { class: 'apart-no' });
      const [x, y] = want.at[m.spot]!;
      const s: Shown = { piece, text: want.text, at: spots[m.spot]!, dx: m.x - x, dy: m.y - y, lead: !!m.lead, g, box: null };
      g.append(...markNodes(want.text, { ...m, x: 0, y: 0, ...(m.lead ? { lead: [x - m.x, y - m.y] } : {}) }, PX));
      this.tint(s);
      return s;
    });
    // 카메라를 돌리는 동안에도 지시선이 다른 번호를 덮지 않게 먼저 그린다
    this.shown.sort((x, y) => +y.lead - +x.lead);
    this.g.replaceChildren(...this.shown.map((s) => s.g));
    this.tell();
    o.invalidate();
  }
  private taken(): [number, number, number, number][] {
    const c = this.host.viewer()?.viewCubeRect;
    return c ? [[c.x, c.y, c.width, c.height]] : [];
  }
  private tint({ piece, g }: Shown): void {
    const on = this.held[piece]?.a.row === this.row;
    g.querySelector('rect')?.setAttribute('fill', on ? '#a8360a' : '#ffffff');
    g.querySelector('text')?.setAttribute('fill', on ? '#ffffff' : INK);
  }
  /** 화면의 그 자리(clientX · clientY)에 놓인 번호의 줄. 없으면 −1 */
  tap(x: number, y: number, slack = 3): number {
    const r = this.host.viewer()?.canvas.getBoundingClientRect();
    if (!r || !this.g) return -1;
    let [best, least] = [-1, Infinity];
    for (const { piece, box } of this.shown) {
      if (!box) continue;
      const [dx, dy] = [Math.max(0, Math.abs(x - r.left - box.x) - box.w / 2), Math.max(0, Math.abs(y - r.top - box.y) - box.h / 2)];
      const by = Math.hypot(dx, dy);
      if (by <= slack && by < least) [best, least] = [this.held[piece]!.a.row, by];
    }
    return best;
  }

  // ───────────────────────── 탭 ─────────────────────────

  /** 상태 글만 다시 쓴다(막대의 초점은 그대로) */
  private tell(): void {
    const el = this.body?.querySelector('.apart-said');
    if (!el) return;
    const said: Mixed[] = [];
    const why = this.host.why();
    if (why) said.push([why]);
    else if (this.opened && !this.plan && !this.failed) said.push(['떨어뜨릴 방향을 정하는 중…']);
    if (this.numbers && this.shown.length) said.push([`보이는 번호 ${fmtCount(this.shown.length)}개`]);
    if (this.numbers && this.missed) said.push([`가려졌거나 자리가 없어 붙이지 않은 번호 ${fmtCount(this.missed)}개`]);
    el.replaceChildren(...said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
    const error = this.body!.querySelector<HTMLElement>('.nest-error')!;
    error.hidden = !this.failed;
    error.textContent = this.failed;
    const range = this.body!.querySelector<HTMLInputElement>('.apart-range');
    if (range) range.disabled = !!why || this.lent;
    const which = this.body!.querySelector<HTMLSelectElement>('[data-apart="unit"]')!;
    which.disabled = this.lent;
    // 찍는 동안에는 보던 가구가 잠깐 바뀐다
    if (!this.lent) unitOptions(which, this.furn.units, this.unit);
    const stuck = this.plan?.stuck.reduce((n, l) => n + l.length, 0) ?? 0;
    const note = this.body!.querySelector<HTMLElement>('.apart-stuck')!;
    note.hidden = !stuck;
    if (stuck) note.replaceChildren(...mixNodes([`서로 물려 곧게 뺄 수 없는 ${fmtCount(stuck)}개는 떨어뜨리지 않고 함께 둡니다.`]));
  }

  render(body: HTMLElement): void {
    if (!this.list) return;
    const percent = (): string => `${Math.round(100 * this.t)}%`;
    const num = h('input', { type: 'checkbox', 'data-apart': 'numbers' });
    num.checked = this.numbers;
    num.addEventListener('change', () => {
      this.numbers = num.checked;
      each.disabled = !this.numbers;
      this.draw();
    });
    // 590차
    const each = h('input', { type: 'checkbox', 'data-apart': 'each' });
    each.checked = this.each;
    each.disabled = !this.numbers;
    each.addEventListener('change', () => {
      this.each = each.checked;
      this.draw();
    });
    const range = h('input', { type: 'range', class: 'apart-range', 'data-apart': 'range', min: '0', max: '100', step: '1', 'aria-label': '떨어뜨리기', 'aria-valuetext': percent() });
    range.value = String(Math.round(100 * this.t));
    const out = h('output', { class: 'count', 'aria-hidden': 'true' }, percent());
    range.addEventListener('input', () => {
      this.t = Number(range.value) / 100;
      out.textContent = percent();
      range.setAttribute('aria-valuetext', percent());
      // 0에서도 사본은 막대를 놓을 때 뺀다(끄는 동안 되풀이해 만들지 않게)
      if (this.t || !this.raised) this.run(this.sync(), FAILED);
      else this.move();
    });
    range.addEventListener('change', () => this.run(this.settle(), FAILED));
    const which = h('select', { class: 'nest-input', 'data-apart': 'unit', 'data-i18n-skip': '' });
    which.addEventListener('change', () => this.see(this.furn.units.find((u) => String(u.no) === which.value) ?? null));
    const paper = h('select', { class: 'nest-input', 'data-apart': 'paper' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    paper.value = this.paper;
    paper.addEventListener('change', () => savePaper(this.d.units, (this.paper = paper.value)));
    const print = h('button', { class: 'mini-btn apart-print', type: 'button' }, '인쇄');
    print.addEventListener('click', () => {
      this.failed = '';
      this.tell();
      this.run(this.print(), '그림을 만들지 못했습니다');
    });
    this.body = h(
      'div',
      { class: 'nest apart' },
      hint('3D 보기의 부품마다 「부품」 목록·DXF·이름표·가공 도면과 같은 번호를 붙입니다. 번호를 누르면 목록의 그 줄로 갑니다.'),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field unit-field', hidden: true }, h('span', {}, '볼 가구'), which)),
      h('label', { class: 'prow opt' }, num, h('span', { class: 'name' }, '부품 번호 보이기')),
      ...(this.list.rows.some((r) => r.count > 1) ? [h('label', { class: 'prow opt' }, each, h('span', { class: 'name' }, '같은 부품은 몇째인지까지(4-3)')), hint('「4-3」은 이름표에 4 3/6으로 적힌, 4번 부품 여섯 개 가운데 셋째입니다.')] : []),
      h('label', { class: 'apart-row' }, h('span', {}, '떨어뜨리기'), range, out),
      h('p', { class: 'nest-error', role: 'alert', hidden: true }),
      h('div', { class: 'apart-said', 'data-i18n-skip': '' }),
      h('p', { class: 'hint apart-stuck', 'data-i18n-skip': '', hidden: true }),
      hint('조립한 방향으로 뺍니다. 끼운 것은 그것을 막는 판이 빠진 다음에 움직입니다. 모형은 바뀌지 않아 저장한 파일과 DXF에는 떨어뜨린 것이 들어가지 않습니다.'),
      hint('떨어뜨린 동안에는 글, 치수, 보조선과 목록에 없는 것은 보이지 않습니다. 재는 동안에는 제자리에 둡니다.'),
      h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '종이'), paper)),
      h('div', { class: 'file-acts' }, print),
      hint('지금 보는 방향의 그림에 번호를 넣고 그 아래에 번호, 이름, 크기, 개수의 표를 붙여 인쇄합니다.'),
    );
    body.append(groupSection('조립 그림', this.body));
    this.tell();
    this.run(this.sync(), FAILED);
  }

  // ───────────────────────── 인쇄 ─────────────────────────

  private async print(): Promise<void> {
    const got = await this.page(this.paper, this.unit ? { kind: [this.unit] } : {});
    if (!got) return;
    // 592차: 표가 길면 작업 묶음처럼 쪽마다 두 단이 이어지게 스스로 가른다
    const { sheet } = got;
    const style = sheet.querySelector('style')!;
    style.remove();
    const fold = folder(this.paper);
    const pages = fold.cut(sheet);
    fold.drop();
    const all = pages.length > 1 ? h('div', { class: 'print-pack', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' }, ...pages.map((x) => h('section', { class: 'pack-page' }, x))) : sheet;
    all.classList.add('print-sheet');
    all.prepend(style);
    printPages(all, all.querySelector('img')!, got.drop);
    this.host.out?.();
  }
  /** 592차: 같은 부품의 몇째까지 붙이는 중인가. 그러면 똑같은 가구도 번호가 저마다 달라 한 번만 그릴 수 없다 */
  get nth(): boolean {
    return this.each && this.numbers;
  }
  /**
   * 591차: 작업 묶음에 넣을 쪽들. 접어 두었으면 제자리의 그림이다. drop: 그림을 다 쓴 뒤 놓는다. 찍지 못했거나 그사이 다른 것이 끼어들었으면 null
   * 592차: 가구마다의 쪽은 그 가구의 사본만 두고 지금 보는 방향에서 다 들게 맞춰 찍는다. 끝나면 보던 가구와 카메라로 되돌린다
   */
  async packs(paper: string, shots: readonly Shot[], alive: () => boolean): Promise<{ sheet: HTMLElement; drop: () => void }[] | null> {
    const { list, unit, t, held, plan, before, gone } = this;
    const v = this.host.viewer();
    if (!list || !v || this.lent) return null;
    const camera = v.getCamera();
    let [turn, put]: [number, CameraState | null] = [this.turn, null];
    const out: { sheet: HTMLElement; drop: () => void }[] = [];
    const on = (): boolean => alive() && turn === this.turn;
    const swap = (to: Unit | null, far: number): void => {
      turn = ++this.turn;
      this.raising = null;
      this.before = this.gone = null;
      this.lower();
      // 놓아 둔 번호는 앞의 부품들의 것이다
      this.erase();
      [this.unit, this.t] = [to, far];
      [this.held, this.plan] = to === unit ? [held, plan] : [[], null];
    };
    this.lent = true;
    this.tell();
    try {
      for (const shot of shots) {
        const to = shot.kind?.[0] ?? null;
        if (to !== this.unit || (shot.all && this.t)) swap(to, shot.all ? 0 : t);
        if (!(await pace(this.t && !this.plan ? this.steps() : this.holding(), on)) || !on()) break;
        if (shot.kind) {
          if (!this.raised) await this.raise();
          const fit = on() ? this.host.camera(this.around()) : null;
          if (fit) v.setCamera((put = fit));
        } else if (put) v.setCamera((put = camera));
        const got = on() ? await this.page(paper, shot) : null;
        if (!got) break;
        out.push(got);
        if (!on()) break;
      }
    } finally {
      this.lent = false;
      if (put && near(v.getCamera(), put)) v.setCamera(camera);
      if (turn !== this.turn) {
        // 그사이 접었거나 가구를 다시 나눴다
        const now = unit && (this.furn.units.find((u) => u.no === unit.no) ?? null);
        if (this.list === list) this.see(now, !!now && now !== unit);
      } else if (this.unit !== unit || this.t !== t || this.raised) {
        if (this.unit !== unit || this.t !== t) swap(unit, t);
        [this.before, this.gone] = [before, gone];
        if (this.opened) {
          this.draw();
          this.run(this.sync(), FAILED);
        }
      }
      this.tell();
    }
    if (out.length === shots.length && alive()) return out;
    out.forEach((x) => x.drop());
    return null;
  }
  private async page(paper: string, { kind, all }: Shot): Promise<{ sheet: HTMLElement; drop: () => void } | null> {
    const { list } = this;
    const [v, o] = [this.host.viewer(), this.host.overlay()];
    if (!v || !o?.frame() || !list) return null;
    // 제자리의 그림도 사본으로 찍는다: 문서의 모서리는 화면의 바탕에 맞춘 색이라 흰 종이에서 흐릴 수 있다
    const own = !this.raised;
    if (own) await this.raise();
    /** 빌린 사본을 뺀다. 그사이 막대를 끌었으면 그대로 */
    const back = (): void => {
      if (own && !this.t && this.raised) this.lower();
    };
    // 부품이 많으면 나눠 본다. 그사이 카메라나 막대가 움직였으면 다시 보고, 세 번째에는 움직일 틈을 주지 않는다
    const turn = this.turn;
    const alive = (): boolean => turn === this.turn && this.raised;
    let [f, looks]: [ViewFrame | null, Look[] | undefined] = [o.frame(), undefined];
    for (let k = 0; f && alive() && !looks; k++) {
      const was = this.state(v, f);
      const steps = this.sights(f);
      if (k < 2) looks = await pace(steps, alive);
      else for (let r = steps.next(); !looks; r = steps.next()) if (r.done) looks = r.value;
      const now = o.frame();
      if (!now || this.state(v, now) !== was) [f, looks] = [now, undefined];
    }
    if (!f || !looks || !alive()) {
      back();
      return null;
    }
    const [pw, ph] = PAPERS[paper]!;
    const [wide, tall] = [pw - 2 * MARGIN, ph - 2 * MARGIN];
    if (all) looks = this.byUnit(looks, all);
    const counts = kind ? this.furn.count(kind[0].own) : null;
    const rows = all?.length ?? counts?.size ?? list.rows.length;
    const lines = rows > SPLIT ? Math.ceil(rows / 2) : rows;
    const crop = this.crop(f);
    // 표가 한 쪽에 함께 들게 그림의 높이를 정한다(표가 길면 반까지만 줄이고 다음 쪽으로)
    const fig = Math.max(0.5 * tall, Math.min(0.78 * tall, tall - 22 - 6.2 * lines));
    const scale = Math.min(wide / crop.w, fig / crop.h);
    const px = PRINT_MM / scale;
    const marks = placeMarks(looks.map(({ want }) => ({ ...want, at: want.at.map(([x, y]): [number, number] => [x - crop.x, y - crop.y]) })), px, crop.w, crop.h);
    const svg = svgEl('svg', { viewBox: `0 0 ${crop.w} ${crop.h}` });
    for (const m of marks) {
      const g = svgEl('g');
      g.append(...markNodes(looks[m.of]!.want.text, m, px));
      svg.append(g);
    }
    const shot = this.shoot(v, Math.min(4, Math.max(1, 8 * scale)));
    const has = new Set(marks.map((m) => looks[m.of]!.want.text));
    const missing = [...new Set(all ? all.map((u) => String(u.no)) : this.held.flatMap(({ a }) => (a.row < 0 ? [] : [this.text(a)])))].filter((x) => !has.has(x));
    const units = all?.map((u) => ({ no: u.no, name: u.name, count: [...this.furn.count(u.own).values()].reduce((m, x) => m + x, 0) }));
    const rest = this.furn.rest.length;
    back();
    const blob = await shot;
    // 찍는 동안 다시 찾았거나 닫았다
    if (this.list !== list) return null;
    const url = URL.createObjectURL(blob);
    const sheet = apartSheet({
      list, d: this.d, paper, url, svg,
      size: [crop.w * scale, crop.h * scale],
      img: { left: -crop.x / crop.w, top: -crop.y / crop.h, width: f.width / crop.w },
      missing,
      each: !all && this.each && list.rows.some((r) => r.count > 1),
      ...(kind ? { kind, counts: counts! } : {}),
      ...(units ? { units, rest } : {}),
    });
    return { sheet, drop: () => URL.revokeObjectURL(url) };
  }
  /** 592차: 부품마다 본 것을 가구마다로. 크게 보이는 부품의 점부터 셋 */
  private byUnit(looks: readonly Look[], units: readonly Unit[]): Look[] {
    const of = new Map(units.flatMap((u, k) => u.own.map((i) => [i, k] as const)));
    const out = units.map((u): Look & { want: { at: [number, number][] } } => ({ piece: u.own[0]!, spots: [], want: { text: String(u.no), at: [], size: 0 } }));
    for (const { piece, spots, want } of [...looks].sort((a, b) => b.want.size - a.want.size)) {
      const own = out[of.get(piece) ?? -1];
      if (!own) continue;
      own.want = { ...own.want, size: own.want.size + want.size, at: [...own.want.at, ...(want.at as [number, number][])].slice(0, 3) };
      own.spots = [...own.spots, ...spots].slice(0, 3);
    }
    return out;
  }
  /** 부품들이 놓인 화면의 자리(둘레를 조금 두고). 너무 작으면 화면의 1/4까지만 */
  private crop(f: ViewFrame): { x: number; y: number; w: number; h: number } {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [i, { box }] of this.held.entries()) {
      const o = this.off(i);
      for (let k = 0; k < 8; k++) {
        const s = projectToScreen(f, [0, 1, 2].map((c) => (k & (1 << c) ? box.max : box.min)[c]! + o[c]!));
        if (s) [x0, y0, x1, y1] = [Math.min(x0, s[0]), Math.min(y0, s[1]), Math.max(x1, s[0]), Math.max(y1, s[1])];
      }
    }
    const side = (lo: number, hi: number, all: number): [number, number] => {
      const pad = 0.03 * all;
      let [a, b] = [Math.max(0, lo - pad), Math.min(all, hi + pad)];
      if (!(b - a >= all / 4)) {
        const mid = Math.min(0.875 * all, Math.max(0.125 * all, Number.isFinite(a + b) ? (a + b) / 2 : all / 2));
        [a, b] = [mid - all / 8, mid + all / 8];
      }
      return [a, b];
    };
    const [[a, b], [c, e]] = [side(x0, x1, f.width), side(y0, y1, f.height)];
    return { x: a, y: c, w: b - a, h: e - c };
  }
  /** 흰 바탕에 밝은 테마로 찍는다. 그리기는 부른 자리에서 끝나므로 화면에는 보이지 않는다 */
  private shoot(v: Viewer3d, scale: number): Promise<Blob> {
    const [sky, grid, axes, axesStyle] = [v.background, v.gridVisible, v.axesVisible, v.axesStyle];
    try {
      // 부품만 남긴다: 하늘과 땅, 격자, 축선, 고른 것의 강조
      if (sky) v.setBackground(null);
      if (grid) v.setGridVisible(false);
      if (axesStyle) v.setAxesStyle(null);
      if (axes) v.setAxesVisible(false);
      v.highlightRanges(null);
      v.setHighlightSegments(null);
      v.setTheme({ base: 'light', background: '#ffffff' });
      v.setItemLooks(this.copies.map((c) => [c.mesh.id, { edgeColor: INK }] as const));
      return v.toBlob({ scale, overlays: false });
    } finally {
      v.setItemLooks(this.copies.map((c) => [c.mesh.id, { edgeColor: null }] as const));
      if (axes) v.setAxesVisible(true);
      if (axesStyle) v.setAxesStyle(axesStyle);
      if (grid) v.setGridVisible(true);
      if (sky) v.setBackground(sky);
      this.host.theme();
      this.host.relight();
    }
  }
}

/** 번호 하나의 그림: 지시선, 상자, 글 */
function markNodes(text: string, m: Pick<Mark, 'x' | 'y' | 'w' | 'h' | 'lead'>, px: number): SVGElement[] {
  const n = (v: number): string => v.toFixed(2);
  const out: SVGElement[] = [];
  if (m.lead) {
    const d = `M${n(m.x)} ${n(m.y)}L${n(m.lead[0])} ${n(m.lead[1])}`;
    out.push(
      svgEl('path', { d, fill: 'none', stroke: '#ffffff', 'stroke-width': n(0.3 * px) }),
      svgEl('path', { d, fill: 'none', stroke: INK, 'stroke-width': n(0.1 * px) }),
      svgEl('circle', { cx: n(m.lead[0]), cy: n(m.lead[1]), r: n(0.2 * px), fill: INK }),
    );
  }
  const name = svgEl('text', { x: n(m.x), y: n(m.y + 0.36 * px), 'text-anchor': 'middle', 'font-size': n(px), 'font-weight': 700, 'font-family': 'system-ui, sans-serif', fill: INK });
  name.textContent = text;
  out.push(svgEl('rect', { x: n(m.x - m.w / 2), y: n(m.y - m.h / 2), width: n(m.w), height: n(m.h), rx: n(m.h / 2), fill: '#ffffff', stroke: INK, 'stroke-width': n(0.1 * px) }), name);
  return out;
}

/** 인쇄할 쪽: 그림과 번호, 그 아래에 부품의 표. kind · counts(592차): 그 가구에 든 부품과 가구 하나의 개수만, units: 부품 대신 가구의 표 */
export function apartSheet(o: {
  list: PlateList; d: Pick<SkpDoc, 'name' | 'units'>; paper: string; url: string; svg: SVGSVGElement; size: [number, number]; img: { left: number; top: number; width: number }; missing: readonly string[]; each?: boolean;
  kind?: Kind; counts?: ReadonlyMap<number, number>; units?: readonly { no: number; name: Mixed; count: number }[]; rest?: number;
}): HTMLElement {
  const [w, tall] = PAPERS[o.paper]!;
  const { per, name: unit } = plainUnit(o.d.units);
  const { units, kind, counts } = o;
  // 591차: 한 묶음에서 가공 도면 · 부품표와 같은 수가 되게 같은 자리까지
  const n = (mm: number): string => fmtNum(mm / per, 2 + Math.ceil(Math.log10(per)));
  const heads = units ? ['번호', '이름', '부품 수'] : ['번호', '이름', '크기', '개수'];
  const rows: [no: string, name: Mixed, ...more: string[]][] = units
    ? units.map((u) => [String(u.no), u.name, fmtCount(u.count)])
    : o.list.rows.flatMap((r, k): (typeof rows)[number][] => { const count = counts ? counts.get(k) : r.count; return count ? [[String(noOf(o.list.rows, k)), names(r), `${r.size.map(n).join(' × ')} ${unit}`, fmtCount(count)]] : []; });
  const cut = rows.length > SPLIT ? Math.ceil(rows.length / 2) : rows.length;
  const table = (from: number, to: number): HTMLElement =>
    h(
      'table',
      {},
      h('thead', {}, h('tr', {}, ...heads.map((x) => h('th', {}, uiText(x))))),
      h('tbody', {}, ...rows.slice(from, to).map(([no, name, ...more]) => h('tr', {}, h('td', {}, no), h('td', {}, ...mixNodes(name)), ...more.map((x) => h('td', {}, x))))),
    );
  const pc = (v: number): string => `${(100 * v).toFixed(3)}%`;
  const date = new Date().toLocaleDateString(document.documentElement.lang || undefined);
  const none = units ? mix`이 그림에 없는 가구 ${F(o.missing.join(', '))}: 가려졌거나 자리가 없습니다` : mix`이 그림에 없는 번호 ${F(o.missing.join(', '))}: 가려졌거나 자리가 없습니다`;
  return h(
    'div',
    { class: 'print-sheet print-apart', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' },
    h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`),
    h('p', { class: 'draw-doc' }, ...mixNodes([F(o.d.name)]), ` · ${date}`),
    kind || units ? h('p', { class: 'unit-name' }, ...mixNodes(kind ? kindName(kind) : ['가구 배치'])) : null,
    h('div', { class: 'apart-fig', style: `width:${o.size[0].toFixed(2)}mm;height:${o.size[1].toFixed(2)}mm` }, h('img', { src: o.url, alt: '', style: `left:${pc(o.img.left)};top:${pc(o.img.top)};width:${pc(o.img.width)}` }), o.svg),
    h('div', { class: 'apart-tables' }, table(0, cut), cut < rows.length ? table(cut, rows.length) : null),
    ...(o.missing.length ? [h('p', {}, ...mixNodes(none))] : []),
    o.rest ? h('p', {}, ...mixNodes([`어느 가구에도 들지 않은 부품 ${fmtCount(o.rest)}개`])) : null,
    kind && kind.length > 1 ? h('p', {}, uiText('개수는 가구 하나에 드는 것입니다.')) : null,
    h('p', { class: 'draw-how' }, uiText(units ? '번호는 가구의 번호입니다. 부품의 번호가 아닙니다.' : '번호는 부품 목록·DXF·이름표·가공 도면과 같습니다.')),
    o.each ? h('p', { class: 'draw-how' }, uiText('「4-3」은 이름표에 4 3/6으로 적힌, 4번 부품 여섯 개 가운데 셋째입니다.')) : null,
  );
}
