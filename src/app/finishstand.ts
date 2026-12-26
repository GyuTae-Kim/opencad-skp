/**
 * 615차: 마감의 안을 3D 보기에 — 바뀐 부품만 새 재질의 사본으로 제자리에 덮거나, 처음 모형은 그대로 두고 그 옆에 안마다 온 가구를 하나씩 세운다. 제안서에 넣을 그림도 여기서 찍는다. finishview.ts와 proposalview.ts가 쓴다.
 *
 * - 문서는 바꾸지 않는다. 제자리에 덮을 때는 문서의 그 면을 가리고(app.ts의 보이기 맞추기가 cover를 부른다) 사본의 면만 더한다: 모서리는 문서의 것이 그대로 보인다
 * - 파일에 있는 무늬 재질은 그 무늬를 입힌다. 무늬의 자리는 자리를 고치지 않은 면을 그리는 것과 같은 셈(projection.ts planeAxes)을 모형의 축에서 한다: 컴포넌트를 돌려 놓았거나 사람이 자리를 고쳐 칠한 것과는 다를 수 있다. 앱에서 정한 재질은 색이거나, 616차부터 넣은 그림이다: 그림의 결을 그 부품의 결(재단할 때와 같은 쪽)에 맞추고 부품의 왼쪽 아래에서 시작한다
 * - 사본을 누르면 문서의 그 부품을 고른 것이다
 * - 일의 양: 바뀐 부품에 든 삼각형, 나란히 세울 때는 온 가구의 삼각형 × 안의 수
 */
import type { CameraState, IndexRange, Viewer3d } from 'opencad-viewer3d';
import type { Mesh3d, Pick3d, Rgba, Texture3d } from 'opencad-viewer3d/types';
import { painted, swapped } from '../convert/finish';
import { planeAxes } from '../projection';
import type { SkpMaterialStat } from '../scene';
import { type Apart, type Copy, copiesOf, runsOf, within } from './apartmesh';
import type { SkpDoc } from './doc';
import { bytesOf, type Pic } from './finishpics';
import { mmPerSceneUnit } from './units';
import { normalizeRanges } from './tree';

type V3 = [number, number, number];
/** 보일 안 하나: 부품마다 바꿀 것(처음 이름 → 새 이름)과 새 재질의 색. at이 없으면 제자리, 있으면 온 가구를 그만큼 옮겨 세운다 */
export interface Look {
  of: ReadonlyMap<number, ReadonlyMap<string, string>>;
  colors: ReadonlyMap<string, Rgba>;
  /** 616차: 새 재질의 그림 */
  pics?: ReadonlyMap<string, Pic>;
  at?: V3;
}
interface Put extends Copy {
  at: V3 | null;
}
export const FINISH = 'finish-';
const NONE: ReadonlyMap<string, string> = new Map();
const NONE_OF: Look['of'] = new Map();

export class FinishStand {
  private puts: Put[] = [];
  private readonly byId = new Map<string, Put>();
  /** 제자리에 덮은 문서의 삼각형들 */
  private veil = new Map<number, IndexRange[]>();
  private round = 0;
  private readonly stats: Map<string, SkpMaterialStat>;

  constructor(
    /** stage(617차): 3D 보기에 놓인 문서. 이 묶음의 문서와 다르면(보관한 장으로 지은 부엌) 그것을 가리고 늘 온 가구의 사본을 세운다 */
    private readonly host: { viewer(): Viewer3d | null; refresh(): void; stage?: SkpDoc },
    private readonly d: SkpDoc,
    private readonly aparts: () => readonly Apart[],
    /** 부품(aparts의 차례)의 왼쪽 아래와, 결이 가는 쪽 · 그 옆쪽(장면의 좌표). 모르면 null */
    private readonly grain: (i: number) => { o: V3; along: V3; across: V3 } | null = () => null,
  ) {
    this.stats = new Map(((d.scene.meta?.materialStats ?? []) as SkpMaterialStat[]).map((s) => [s.name, s]));
  }

  private get guest(): boolean {
    return !!this.host.stage && this.host.stage !== this.d;
  }
  get on(): boolean {
    return this.puts.length > 0;
  }
  /** 이 안들을 보인다(빈 목록이면 처음 모형만). 앞의 것은 거둔다 */
  show(asked: readonly Look[]): void {
    const v = this.host.viewer();
    if (!v) return;
    const here: V3 = [0, 0, 0];
    const looks = this.guest ? [...(asked.some((x) => !x.at) ? [] : [{ of: NONE_OF, colors: new Map<string, Rgba>(), at: here }]), ...asked.map((x) => (x.at ? x : { ...x, at: here }))] : asked;
    const had = this.on;
    this.clear(v);
    const { meshes } = this.d.scene;
    this.round++;
    looks.forEach((look, n) => {
      const color = (name: string): Rgba | null => look.colors.get(name) ?? this.stats.get(name)?.color ?? null;
      this.aparts().forEach((a, i) => {
        const swap = look.of.get(i) ?? NONE;
        const own = a.from.flatMap(({ item, tris }) => { const { id } = meshes[item]!; const to = swapped(this.name(this.d.meshMaterial.get(id)), this.name(this.d.meshBackMaterial.get(id)), swap); return to ? [{ item, tris, to }] : []; });
        if (!look.at && !own.length) return;
        // 제자리면 바뀐 면만, 옮겨 세우면 모두
        const part: Apart = look.at ? a : { ...a, from: own.map(({ item, tris }) => ({ item, tris })), lines: [] };
        copiesOf(this.d, part, i, () => true).forEach((c, k) => {
          const to = own.find((x) => x.item === c.item)?.to;
          const { id } = meshes[c.item]!;
          const { edges, ...bare } = c.mesh;
          let mesh: Mesh3d = to ? this.dressed(bare, [this.name(this.d.meshMaterial.get(id)), this.name(this.d.meshBackMaterial.get(id))], to, color, look.pics?.get(to[0]), i) : bare;
          if (look.at && edges) mesh = { ...mesh, edges };
          mesh = { ...mesh, id: `${FINISH}${this.round}-${n}-${i}-${k}` };
          const put: Put = { ...c, mesh, at: look.at ?? null };
          this.puts.push(put);
          this.byId.set(mesh.id, put);
          v.setMesh(mesh);
        });
        if (!look.at) for (const { item, tris } of own) this.veil.set(item, normalizeRanges([...(this.veil.get(item) ?? []), ...runsOf(tris)]));
      });
    });
    const moved = this.puts.flatMap(({ mesh, at }) => (at ? [[mesh.id, Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...at, 1)] as const] : []));
    if (moved.length) v.setItemMatrices(moved);
    if (had || this.on) this.host.refresh();
  }
  private name(s: string | undefined): string {
    return s && s !== '기본 재질' ? s : '';
  }
  /** 새 재질의 그물. 파일의 무늬 재질이면 무늬까지 */
  private dressed(m: Mesh3d, was: readonly [string, string], to: readonly [string, string], color: (name: string) => Rgba | null, pic: Pic | undefined, part: number): Mesh3d {
    const out = painted(m, was, to, color);
    if (pic && to[0] !== was[0]) return this.pictured(out, m, pic, part);
    const s = to[0] === was[0] ? undefined : this.stats.get(to[0]);
    if (!s?.texture || !s.tile) return out;
    const [w, h] = s.tile.map((v) => (v * 25.4) / mmPerSceneUnit(this.d.scene.units)) as [number, number];
    if (!(w > 0 && h > 0)) return out;
    const { positions: P, origin: o = [0, 0, 0], indices: I } = m;
    const uvs = new Float32Array((2 * P.length) / 3);
    // 평평한 면의 그물에는 법선이 없다: 삼각형에서 낸다(꼭짓점은 면마다 따로다)
    const at = (i: number): V3 => [0, 1, 2].map((c) => P[3 * i + c]! + o[c]!) as V3;
    for (let t = 0; t + 2 < (I?.length ?? P.length / 3); t += 3) {
      const own = [0, 1, 2].map((k) => (I ? I[t + k]! : t + k));
      const [a, b, c] = own.map(at) as [V3, V3, V3];
      const [p, q] = [[0, 1, 2].map((k) => b[k]! - a[k]!), [0, 1, 2].map((k) => c[k]! - a[k]!)] as [number[], number[]];
      const n = [p[1]! * q[2]! - p[2]! * q[1]!, p[2]! * q[0]! - p[0]! * q[2]!, p[0]! * q[1]! - p[1]! * q[0]!];
      const long = Math.hypot(n[0]!, n[1]!, n[2]!);
      if (!long) continue;
      const [X, Y] = planeAxes(n.map((v) => v / long));
      [a, b, c].forEach((v, k) => {
        uvs[2 * own[k]!] = (v[0] * X[0] + v[1] * X[1] + v[2] * X[2]) / w;
        uvs[2 * own[k]! + 1] = (v[0] * Y[0] + v[1] * Y[1] + v[2] * Y[2]) / h;
      });
    }
    return { ...out, texture: s.texture, uvs };
  }
  /** 넣은 그림마다의 무늬와, 3D 보기의 장면에 더해 둔 것 */
  private readonly sheets = new Map<string, Texture3d>();
  private readonly lent = new Set<Texture3d>();
  /** 3D 보기는 장면의 무늬 목록에서 찾는다: 사본을 세우는 동안만 넣어 둔다 */
  private lend(t: Texture3d): void {
    if (this.lent.has(t)) return;
    this.lent.add(t);
    const { scene } = this.d;
    const l = (scene.textures ??= []);
    l.push(t);
    const now = this.host.viewer()?.scene;
    if (now && now.textures !== l) now.textures = l;
  }
  /** 616차: 넣은 그림을 입힌다. 면마다 결이 가는 쪽을 그림의 세로(side면 가로)에 맞춘다. 결을 가로지르는 옆면은 두께 쪽으로 */
  private pictured(out: Mesh3d, { positions: P, origin: o = [0, 0, 0], indices: I }: Mesh3d, pic: Pic, part: number): Mesh3d {
    const g = this.grain(part);
    if (!g) return out;
    let sheet = this.sheets.get(pic.src);
    if (!sheet) this.sheets.set(pic.src, (sheet = { id: `${FINISH}pic-${this.sheets.size}`, ...bytesOf(pic) }));
    this.lend(sheet);
    const mm = mmPerSceneUnit(this.d.scene.units);
    const uvs = new Float32Array((2 * P.length) / 3);
    const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
    const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
    const at = (i: number): V3 => [0, 1, 2].map((c) => P[3 * i + c]! + o[c]! - g.o[c]!) as V3;
    for (let t = 0; t + 2 < (I?.length ?? P.length / 3); t += 3) {
      const own = [0, 1, 2].map((k) => (I ? I[t + k]! : t + k));
      const l = own.map(at) as [V3, V3, V3];
      const n = cross([0, 1, 2].map((k) => l[1][k]! - l[0][k]!), [0, 1, 2].map((k) => l[2][k]! - l[0][k]!));
      const long = Math.hypot(...n);
      if (!long) continue;
      const u = n.map((v) => v / long);
      const lead = Math.abs(dot(g.along, u)) < 0.7 ? g.along : g.across;
      const flat = lead.map((v, k) => v - dot(lead, u) * u[k]!);
      const run = flat.map((v) => v / Math.hypot(...flat));
      // 밖에서 보아 오른쪽 × 위 = 바깥
      const [right, up] = pic.side ? [run, cross(u, run)] : [cross(run, u), run];
      l.forEach((p, k) => { uvs[2 * own[k]!] = (mm * dot(p, right)) / pic.w; uvs[2 * own[k]! + 1] = (mm * dot(p, up)) / pic.h; });
    }
    return { ...out, texture: sheet.id, uvs };
  }
  /** 모두 거둔다 */
  hide(): void {
    const v = this.host.viewer();
    if (!v || !this.on) return;
    this.clear(v);
    this.host.refresh();
  }
  private clear(v: Viewer3d): void {
    for (const { mesh } of this.puts) v.removeMesh(mesh.id);
    this.forget();
  }
  /** 다른 문서를 연다: 장면을 새로 올리니 3D는 그대로 둔다 */
  forget(): void {
    const { textures } = this.d.scene;
    if (textures && this.lent.size) for (let k = textures.length - 1; k >= 0; k--) if (this.lent.has(textures[k]!)) textures.splice(k, 1);
    this.lent.clear();
    this.puts = [];
    this.byId.clear();
    this.veil.clear();
  }
  /** 문서의 보이기를 맞출 때: 덮은 면을 가린다. 사람이 숨긴 것은 사본도 숨긴다 */
  cover(hidden: Map<number, IndexRange[]>): void {
    const v = this.host.viewer();
    if (!v || !this.on) return;
    if (this.guest) {
      const { scene } = this.host.stage!;
      for (const x of [...scene.meshes, ...scene.lines, ...(scene.points ?? [])]) v.setItemVisible(x.id, false);
      return;
    }
    for (const c of this.puts) {
      v.setItemVisible(c.mesh.id, v.isVisible(this.d.scene.meshes[c.item]!.id));
      const gone = within(c, hidden.get(c.item) ?? []);
      v.setHiddenRanges(c.mesh.id, gone.length ? { prims: gone, edges: [] } : null);
    }
    for (const [item, l] of this.veil) hidden.set(item, normalizeRanges([...(hidden.get(item) ?? []), ...l]));
  }
  /** 사본을 고른 것을 문서의 것으로 */
  home(p: Pick3d): Pick3d | null {
    const c = this.byId.get(p.id);
    if (!c) return null;
    const tri = c.tris[p.kind === 'edge' ? 0 : (p.raw ?? p.index)] ?? c.tris[0]!;
    return { ...p, kind: 'mesh', id: this.d.scene.meshes[c.item]!.id, index: tri, raw: tri, point: p.point.map((v, k) => v - (c.at?.[k] ?? 0)) as V3 };
  }
  /** 그 안을 제자리에 덮고 그 카메라로 찍는다. 흰 바탕에 부품과 둘레의 것만. 보던 것과 카메라로 되돌린다 */
  async shoot(look: Look | null, camera: CameraState, back: { looks: readonly Look[]; theme(): void; relight(): void }, scale: number): Promise<Blob | null> {
    const v = this.host.viewer();
    if (!v) return null;
    const stood = this.on;
    const [was, sky, grid, axes, style, light] = [v.getCamera(), v.background, v.gridVisible, v.axesVisible, v.axesStyle, v.lighting];
    let shot: Promise<Blob>;
    try {
      this.show(look ? [{ of: look.of, colors: look.colors }] : []);
      if (sky) v.setBackground(null);
      if (grid) v.setGridVisible(false);
      if (style) v.setAxesStyle(null);
      if (axes) v.setAxesVisible(false);
      v.highlight(null);
      v.highlightRanges(null);
      v.setHighlightSegments(null);
      v.setTheme({ base: 'light', background: '#ffffff' });
      v.setCamera(camera);
      // 보는 쪽의 왼쪽 위에서 비추는 밝은 빛: 화면의 고정 조명은 앞면을 재질의 색보다 어둡게 칠한다. 그림자를 켜 두었으면 그 빛 그대로
      if (!light?.shadows) { const [yaw, pitch] = [camera.yaw - 0.5, Math.min(1.3, camera.pitch + 0.35)]; v.setLighting({ sun: { direction: [Math.sin(yaw) * Math.cos(pitch), -Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)], intensity: 0.32 }, ambient: 0.74 }); }
      // 그리기는 부른 자리에서 끝난다: 아래에서 되돌려도 그림은 그대로다
      shot = v.toBlob({ scale, overlays: false });
    } finally {
      v.setCamera(was);
      v.setLighting(light);
      if (axes) v.setAxesVisible(true);
      if (style) v.setAxesStyle(style);
      if (grid) v.setGridVisible(true);
      if (sky) v.setBackground(sky);
      back.theme();
      if (stood || back.looks.length || !this.guest) this.show(back.looks);
      else this.hide();
      back.relight();
    }
    return shot;
  }
}
