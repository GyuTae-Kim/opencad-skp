/**
 * SKP STL 변환 쪽의 변환기(첫 파일을 넣을 때 받는 몫 — page.ts lazyWork): 앱 열기와 같은 해석 워커(app/client.ts ParseClient·worker/parse.worker.ts)에
 * 파일(File 그대로 — 화면에서 읽지 않는다)을 넘겨 STL·OBJ 바이트만 받는다(워커 안 일은 meshjob.ts — 장면·3D 보기는 이 쪽에 오지 않는다).
 * 파일마다 워커에 남는 문서가 없고, 기다리는 파일을 다 돌면(release) 워커를 놓는다 — 큰 모형 여럿을 차례로 넣어도 메모리는 한 벌만.
 */
import { ParseClient } from '../app/client';
import { baseName } from '../app/format';
import { uiText } from '../app/i18n';
import type { MeshScope, SaveFormat } from '../app/protocol';
import { allCutFailure, BENT_NOTE, hiddenNote, MESH_MIME, MeshRefused, type MeshFile, type MeshTarget, noFacesFailure, noticeFailure, openCutNote, outputName } from './rules';

export class MeshMaker {
  private readonly client = new ParseClient();

  /** 파일 하나 → STL·OBJ·GLB(앱에서는 DXF도 — 562차). 옛 판·그릴 것 없음은 그 알림, 보이는 면이 없으면 「바꿀 면이 없습니다」로 MeshRefused */
  async make(file: File, t: Omit<MeshTarget, 'format'> & { format: SaveFormat }, progress: (fraction: number) => void, scope?: MeshScope): Promise<MeshFile> {
    const r = await this.client.mesh(baseName(file.name), file, t.format, (f) => progress(f), t.format !== 'stl' ? [uiText('기본 재질'), uiText('재질 {0}'), t.edges || scope?.edges ? uiText('모서리') : undefined, scope?.cuts ? uiText('잘린 면') : undefined] : undefined, scope, t.edges);
    if (r.unsupported) throw new MeshRefused(noticeFailure(r.unsupported, 'unsupported'));
    if (r.empty) throw new MeshRefused(noticeFailure(r.empty, 'empty'));
    if (!r.triangles && !r.segments && !r.outline && !r.plates && !r.back) throw new MeshRefused(scope?.cuts ? allCutFailure() : noFacesFailure());
    const out: MeshFile = { blob: new Blob([r.data], { type: MESH_MIME[t.format] }), name: outputName(file.name, t.format), triangles: r.triangles, meshes: r.meshes };
    if (r.modelUnit) out.modelUnit = r.modelUnit;
    if (r.segments) out.segments = r.segments;
    if (r.notice) out.notice = r.notice;
    if (r.warnings) out.warnings = r.warnings;
    if (r.hidden) out.note = hiddenNote(r.hidden);
    if (r.bent) out.bent = BENT_NOTE;
    if (r.open) out.open = openCutNote(r.open);
    if (r.outline) out.outline = r.outline;
    if (r.plates) out.plates = r.plates;
    if (r.shapes) out.shapes = r.shapes;
    if (r.prints) out.prints = r.prints;
    if (r.goods) out.goods = r.goods;
    if (r.lays) out.lays = r.lays;
    if (r.sized) out.sized = r.sized;
    if (r.made) out.made = r.made;
    if (r.fitted) out.fitted = r.fitted;
    if (r.rowed) out.rowed = r.rowed;
    if (r.faced) out.faced = r.faced;
    if (r.insided) out.insided = r.insided;
    if (r.back) out.back = r.back;
    if (r.cab) out.cab = r.cab;
    if (r.run) out.run = r.run;
    if (r.versus) out.versus = r.versus;
    return out;
  }

  /** 돌던 해석을 멈춘다(워커를 끝낸다 — 다음 파일은 새 워커) */
  cancel(): void {
    this.client.cancel();
  }

  /** 워커를 놓는다(기다리는 파일을 다 돌았을 때 — 다음 파일은 새 워커) */
  release(): void {
    this.client.dispose();
  }
}
