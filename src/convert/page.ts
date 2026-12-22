/**
 * SKP STL 변환 쪽 화면: skp-stl-converter/index.html의 정적 틀에 몸(tool.ts — 파일 넣기·차례·결과 목록·ZIP·알림)을 붙인다.
 * 이 쪽 것: 저장 형식(name=format — STL(이진)·OBJ·GLB) 고르기, GLB의 「모서리 선 넣기」(name=edges), 결과 줄의 「삼각형 n · 단위 mm(GLB는 m) · 모형 단위 · 크기」.
 */
import { h } from '../app/dom';
import { formatBytes } from '../app/format';
import type { MeshMaker } from './make';
import { FileQueue } from './queue';
import { DEFAULT_TARGET, FORMAT_TITLE, MakerGone, type MeshFile, meshFailure, meshSummary, type MeshTarget, meshTarget, zipFileName } from './rules';
import { type FileTool, mountFileTool, need } from './tool';

export type StlPage = FileTool<MeshTarget, MeshFile>;

/** 변환기 중 이 화면이 쓰는 것(make.ts MeshMaker) */
export type MeshWork = Pick<MeshMaker, 'make' | 'cancel' | 'release'>;

/**
 * 변환기를 처음 부를 때 받는다: 해석 워커 손님·변환 규칙(앱과 함께 쓰는 조각)을 쪽 첫 화면에서 받지 않게.
 * 받지 못하면(인터넷 끊김·새 배포 뒤 옛 조각) 그 파일은 「변환 기능을 받지 못했습니다」(MakerGone)로 끝나고, 다음 파일에서 다시 받는다.
 * 멈추기·놓기는 받은 뒤에만(받기 전에는 할 일이 없다)
 */
export function lazyWork(load: () => Promise<MeshWork>): MeshWork {
  let ready: Promise<MeshWork> | undefined;
  let work: MeshWork | undefined;
  return {
    async make(file, target, progress) {
      const w = await (ready ??= load().then(
        (x) => (work = x),
        (e: unknown) => {
          ready = undefined;
          throw new MakerGone(e);
        },
      ));
      return w.make(file, target, progress);
    },
    cancel() {
      work?.cancel();
    },
    release() {
      work?.release();
    },
  };
}

export function mountStlConverter(root: HTMLElement, maker: MeshWork): StlPage {
  const formats = [...root.querySelectorAll<HTMLInputElement>('input[name="format"]')];
  // 560차: GLB를 고른 때만 보이는 칸
  const edges = need<HTMLInputElement>(root, 'input[name="edges"]', 'skp-stl-converter');
  const edgeBox = need<HTMLElement>(root, '#cv-edges', 'skp-stl-converter');
  const selected = (): MeshTarget => meshTarget(formats.find((r) => r.checked)?.value ?? DEFAULT_TARGET.format, edges.checked);
  const paint = (): void => void (edgeBox.hidden = selected().format !== 'glb');
  for (const r of formats) r.addEventListener('change', paint);
  paint();

  return mountFileTool<MeshTarget, MeshFile>(root, {
    page: 'skp-stl-converter',
    queue: (hooks, admit) => new FileQueue<MeshTarget, MeshFile>((file, t, progress) => maker.make(file, t, progress), (e, file) => meshFailure(e, file.name), selected(), hooks, admit),
    selected,
    same: (a, b) => a.format === b.format && !a.edges === !b.edges,
    inputs: [...formats, edges],
    // 옮길 글(형식 글)은 마디 하나 — 번역층이 사전 원문으로 옮긴다
    title: (t) => [h('span', {}, FORMAT_TITLE[t.format])],
    summary: meshSummary,
    meta: (r) => formatBytes(r.blob.size),
    zipName: zipFileName,
    // 558차: 공용 통계(opencad-site-kit ExportFormat)에 아직 GLB가 없다
    format: (t) => (t.format === 'glb' ? undefined : t.format),
    abort: () => maker.cancel(),
    idle: () => maker.release(),
  });
}
