/**
 * 622차: 칠할 면을 3D 보기에 색으로(paintview.ts) — 칠할 면만 색을 입힌 사본으로 제자리에 덮는다. 쪽마다의 색과 뜻은 COLORS와 화면의 글이다.
 *
 * - 문서는 바꾸지 않는다: 문서의 그 면을 가리고(app.ts의 보이기 맞추기가 cover를 부른다) 사본의 면만 더한다. 모서리는 문서의 것이 그대로 보인다
 * - 사본을 누르면 문서의 그 부품을 고른 것이다. 사람이 숨긴 것은 사본도 숨긴다
 * - 일의 양: 칠할 부품에 든 삼각형
 */
import type { IndexRange, Pick3d, Viewer3d } from 'opencad-viewer3d';
import type { Rgba } from 'opencad-viewer3d/types';
import { painted } from '../convert/finish';
import { type Apart, type Copy, copiesOf, runsOf, within } from './apartmesh';
import type { SkpDoc } from './doc';
import { normalizeRanges } from './tree';

/** 앞 · 뒤 · 옆 · 안쪽. 색을 가려 보기 어려운 사람도 가르는 넷으로 골랐다(스스로 정한 것) */
export const COLORS = ['#0072b2', '#e69f00', '#009e73', '#cc79a7'] as const;
const rgba = (hex: string): Rgba => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255).concat(1) as unknown as Rgba;
export const PAINT = 'paint-';

export class PaintStand {
  private puts: Copy[] = [];
  private readonly byId = new Map<string, Copy>();
  private veil = new Map<number, IndexRange[]>();
  private round = 0;
  constructor(private readonly host: { viewer(): Viewer3d | null; refresh(): void }, private readonly d: SkpDoc) {}
  get on(): boolean {
    return this.puts.length > 0;
  }
  /** 부품마다, 삼각형마다(apartmesh.ts pieceOf의 차례) 몇째 색인가. 255면 덮지 않는다 */
  show(parts: readonly { part: Apart; of: Uint8Array }[]): void {
    const v = this.host.viewer();
    if (!v) return;
    this.clear(v);
    this.round++;
    parts.forEach(({ part, of }, n) => {
      COLORS.forEach((hex, c) => {
        let at = 0;
        const from = part.from.flatMap(({ item, tris }) => { const start = at; at += tris.length; const own = tris.filter((_, i) => of[start + i] === c); return own.length ? [{ item, tris: own }] : []; });
        if (!from.length) return;
        copiesOf(this.d, { ...part, from, lines: [] }, n).forEach((copy, k) => {
          const mesh = { ...painted(copy.mesh, ['', ''], [hex, hex], () => rgba(hex)), id: `${PAINT}${this.round}-${n}-${c}-${k}` };
          const put = { ...copy, mesh };
          this.puts.push(put);
          this.byId.set(mesh.id, put);
          v.setMesh(mesh);
        });
        for (const { item, tris } of from) this.veil.set(item, normalizeRanges([...(this.veil.get(item) ?? []), ...runsOf(tris)]));
      });
    });
    this.host.refresh();
  }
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
    this.puts = [];
    this.byId.clear();
    this.veil.clear();
  }
  /** 문서의 보이기를 맞출 때: 덮은 면을 가린다 */
  cover(hidden: Map<number, IndexRange[]>): void {
    const v = this.host.viewer();
    if (!v || !this.on) return;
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
    return { ...p, kind: 'mesh', id: this.d.scene.meshes[c.item]!.id, index: tri, raw: tri };
  }
}
