/**
 * 해석 워커: SketchUp(.skp) 파일을 화면 밖에서 해석해 Scene3d로 돌려준다.
 * 화면이 그룹·컴포넌트를 여러 단계로 고를 수 있게 outline(나무)을, 부드러운 모서리·숨긴 형상(숨긴 주석 선분 포함)을 켜고 끌 수 있게 extras를,
 * 곡면을 SketchUp처럼 부드럽게 칠하게 smooth(꼭짓점 법선)를 켜고 읽는다.
 * 꾸러미 안 그림(무늬·미리보기)을 먼저 꺼내(개수·크기 한도) 무늬 재질 그림은 해석기에 넘겨 3D 무늬로 입히고(scene.textures),
 * 색을 바꾼 무늬·알파 그림은 여기서 풀어 손질한다(textures.ts — 큰 모형은 첫 그림 뒤로 미뤄 화면의 손질 워커가 한다, 61차·103차). 그림 바이트는 화면이 Blob 주소로 바꾼다(견본·미리보기).
 * 결과의 형식 배열·ImageBitmap은 복사 없이 넘긴다(app/protocol.ts collectTransfers).
 * 파일은 Blob·File로 받아 통째로 읽지 않는다: 2021+ 꾸러미는 목록과 필요한 항목만 읽고 model.dat는 덩이씩 읽으며 푼다(skpFileToScene, src/range.ts).
 * 결과를 보낸 뒤 파일 내용 지문(SHA-256)을 덩이씩 읽으며 구해 따로 보낸다(측정 안내를 파일별로 기억하는 열쇠 — 화면을 기다리게 하지 않는다).
 * 34차: 큰 모형(isBigScene)은 지문을 여기서 구하지 않고 결과에 separatePrint를 단다 — 화면이 이 워커를 곧바로 끝내(heap과 해석하며 남긴 쓰레기를
 * 한꺼번에 놓는다) 지문 워커(print.worker.ts)에 묻는다.
 * 큰 모형(화면이 나눠 올리는 기준 isBigScene)은 넘기기 전에 법선·무늬 좌표를 작은 정수 배열로 줄인다(pack.ts — 28차, 코어 0.26.0).
 * 그래픽 문맥 복구 때 이 워커로 파일을 다시 풀지 않는다(29차 — 화면이 쥔 것을 코어가 다시 올리고, 색 바꾼 무늬만 작은 recolor.worker.ts가 다시 손질한다).
 *
 * 'compare'(561차 앞 판과 견주기): 두 파일을 중간 모형까지만 읽어 견준 결과만 보낸다(src/compare.ts — 누른 때만 받는 조각).
 * 'mesh'(SKP STL 변환 쪽 — src/convert): 같은 해석(readScene)으로 읽어 이 워커 안에서 STL·OBJ 바이트로 바꿔 그것만 보낸다(convert/meshjob.ts).
 * 장면·그림은 보내지 않고 지문도 구하지 않는다 — 끝나면 워커에 남는 문서가 없다(여러 파일을 차례로 넣어도 한 벌만).
 */
/// <reference lib="webworker" />
import { TEXTURE_LIMIT } from 'opencad-viewer3d/texture';
import { skpFileToScene, STREAM_MIN_BYTES, type SkpFileResult, type SkpImages } from '../index';
import { type CompareAnswer, type CompareRequest, collectTransfers, errorText, isBigScene, sceneHasGeometry, type DeferNotice, type MeshRequest, type MeshResult, type ParseRequest, type ParseNotice, type ParseResponse, type ParseResult } from '../app/protocol';
import { sceneToMeshFile, skpSource, WRITE_SHARE } from '../convert/meshjob';
import { deferAllowed, dropPbrMaps, markDeferredTrim, PBR_MIN_TEXTURE_LIMIT, prepareSceneTextures } from './textures';
import { damageNotice, emptySceneNotice, hiddenOnlyNotice, unsupportedNotice } from './notice';
import { packBigScene } from './pack';
import { filePrint } from './print';
import { splitLongAttrs } from './attrlong';
import { progressFor } from './progress';
import { pipeInflate } from '../inflatepipe';
import { pumpInflate } from '../modelstream';
import type { Scene3d } from 'opencad-viewer3d/types';
import type { CmpSide } from '../compare';
import type { FitMemo } from '../convert/platesjob';
import type { SkpAttrDictsMeta } from '../meta';
import { isOutOfMemory } from '../oom';

const ctx = self as unknown as DedicatedWorkerGlobalScope;

function post(msg: ParseResponse, transfer: Transferable[] = []): void {
  ctx.postMessage(msg, transfer);
}

/**
 * 오류 응답 글. 269차: 파일을 읽다·풀다·장면을 만들다·결과를 옮기다 기기 메모리가 모자라면(oom.ts — RangeError 「Array buffer allocation failed」·
 * DataCloneError 「out of memory」) 영어 원문 대신 이미 있는 메모리 글(app/client.ts — 이 워커가 응답 없이 죽었을 때와 같은 글)로
 */
const failText = (e: unknown): string => (isOutOfMemory(e) ? '해석 워커가 멈췄습니다(메모리가 모자랄 수 있습니다)' : errorText(e));

/** 풀기 워커(49차 — inflate.worker.ts). 워커 안에서 워커를 띄울 수 없는 곳이면 null(같은 스레드에서 푼다) */
function inflateWorker(): Worker | null {
  if (typeof Worker !== 'function') return null;
  try {
    return new Worker(new URL('./inflate.worker.ts', import.meta.url), { type: 'module', name: 'opencad-skp-inflate' });
  } catch {
    return null;
  }
}

/**
 * 파일 → 장면과 그림. 그림을 먼저 꺼내고(개수·한 장·전체 크기 한도는 주지 않는다 — 521차부터 기본값도 없음. 2020 이하는 여기서 모형을 다 읽고 해석기가 이어 쓴다)
 * 그 무늬 그림으로 장면을 만든다. 큰 2021+ 모형의 model.dat(압축 1 MiB 이상)는 파일에서 덩이씩 읽어 브라우저 내장 풀기로
 * 조각조각 풀면서 읽는다(직접 푸는 것보다 몇 배 빠르고, 파일 바이트도 풀린 model.dat 전체도 들지 않는다 — 안 되면 해석기가 직접 푼다).
 * 49차: 풀기는 풀기 워커가 맡아 이 워커의 객체 읽기와 겹친다(src/inflatepipe.ts — 풀면서 읽을 때만 띄우고 다 쓰면 끈다.
 * 그림·재질을 읽는 동안 미리 띄워 두는 것과 처음 열기 때가 같았다)
 */
function readScene(file: Blob, rawName: string, progress: (fraction: number, stage: string) => void, placements = false, fine = false): Promise<SkpFileResult> {
  const name = rawName.replace(/^.*[\\/]/, '');
  const streamMin = STREAM_MIN_BYTES;
  progress(0.01, '그림 꺼내는 중');
  const inflate = pipeInflate(inflateWorker, pumpInflate);
  // 훑기 도구(scripts/sweep/probe.ts)가 같은 선택을 쓰는지 시험이 이 줄을 견준다(tests/sweep.test.ts)
  return skpFileToScene(file, { name, outline: true, extras: true, smooth: true, onProgress: progress, streamMin, images: { onProgress: (f) => progress(0.02 + 0.6 * f, '모형 요소 읽는 중') }, placements, fine, inflate });
}

async function open(req: ParseRequest): Promise<ParseResult> {
  // 진행 알림(같은 단계 글은 40 ms마다, 첫 알림·나아간 새 단계 글은 곧바로 — progress.ts)
  const progress = progressFor((fraction, stage) => post({ id: req.id, type: 'progress', fraction, stage }));
  const t0 = performance.now();
  const read = await readScene(req.file, req.name, progress);
  const scene = read.scene;
  const images: SkpImages | undefined = read.images;
  const result: ParseResult = { scene, ms: 0 };
  // 55차: PBR 그림 바이트는 장면 무늬가 든다(같은 배열) — 화면 쪽 그림 목록에는 넘기지 않는다(놓기 뒤에도 화면이 붙들지 않게)
  if (images) delete images.pbr;
  if (images && (images.model || images.materials.length || images.components.length || images.scenes.length)) result.images = images;
  if (scene.textures?.length) {
    const limit = req.textureLimit && req.textureLimit > 0 ? req.textureLimit : TEXTURE_LIMIT;
    // 휴대 기기·작은 메모리(무늬 한도가 작다)는 PBR 그림을 넣지 않는다(값만 준 거칠기·금속은 둔다)
    if (limit < PBR_MIN_TEXTURE_LIMIT) dropPbrMaps(scene);
    // 61차: 큰 모형(화면이 놓아 올린다)은 손질을 첫 그림 뒤로 미룬다 — pending을 달고 바이트는 그대로 넘기면
    // 화면이 쥐었다가 손질 워커(recolor.worker.ts)로 손질해 준다(app/release.ts ContextWatch.fill. 61차는 알파 칸이 없는 색 바꾸기만 —
    // 165 MB 표본에서 손질 57장 가운데 48장). 103차: 코어 0.95.0 setTexture로 잰 alpha도 장면을 올린 뒤 주므로 알파를 재는 무늬까지 모두(57장).
    // 62차: 화면이 놓기 조각을 받았다고 알린 뒤에만(DeferNotice — 받지 못했으면 예전처럼 여기서 손질한다)
    const skip = isBigScene({ scene }) && (await deferAllowed(() => deferOk)) ? markDeferredTrim(scene) : undefined;
    const prep = await prepareSceneTextures(scene, limit, (d, n) => progress(0.96 + (0.02 * d) / Math.max(1, n), '무늬 그림 손질하는 중'), skip?.size ? { skip } : {});
    // 색을 바꾼 무늬는 재질 목록 견본도 바꾼 색으로
    if (images && prep.swatches.size)
      images.materials = images.materials.map((m) => {
        const sw = prep.swatches.get(m.folder);
        return sw ? { ...m, bytes: sw, mime: 'image/png' } : m;
      });
  }
  // 큰 모형은 법선(Int8 정점 4값)·무늬 좌표(Int16과 변환 — 오차가 큰 그물은 Float32)를 줄여 넘긴다. 무늬 손질(무늬를 빼면 그 무늬 좌표도 지운다) 뒤에
  const packed = packBigScene(scene);
  if (packed) result.packed = packed;
  // 일부만 읽었거나 고쳐 읽은 파일의 알림(41차 — 글을 첫 화면 JS에 두지 않으려고 여기서 만든다. 화면은 그대로 보인다)
  const notice = damageNotice(scene, req.name);
  if (notice) result.notice = notice;
  // 그릴 것이 없는 장면의 알림도(53차 — 같은 까닭으로 여기서 만든다). 311차: 그릴 것이 모두 숨긴 형상이면 그 안내(화면은 열고 손상 알림이 없을 때 띄운다)
  const empty = sceneHasGeometry(scene) ? hiddenOnlyNotice(scene, req.name) : emptySceneNotice(scene, req.name);
  if (empty) result.empty = empty;
  // 아직 읽지 못하는 옛 판의 알림도(62차 — 같은 까닭으로 여기서 만든다. 화면은 이 알림이 있으면 장면을 보이지 않는다)
  const old = unsupportedNotice(scene, req.name);
  if (old) result.unsupported = old;
  // 269차: 한도(images.ts 개수·한 장·전체 크기)·모르는 꼴·읽기 실패로 건너뛴 그림의 경고(이미 있는 글)를 장면 경고 끝에 — 전에는 그림 목록에만 남아
  // 화면이 보이지 않았다(그 무늬 재질은 조용히 평균색). 손상·빈 모형·옛 판 알림은 위에서 고른 그대로
  if (images?.warnings.length) scene.warnings = [...(scene.warnings ?? []), ...images.warnings];
  // 아주 긴 속성 글 값은 앞부분만 장면 정보로, 원래 글은 Blob으로(47차 — 펼칠 때 화면이 잘라 읽는다)
  const long = splitLongAttrs((scene.meta as { attributes?: SkpAttrDictsMeta[] } | undefined)?.attributes);
  if (long) result.attrLong = long;
  progress(0.98, '화면으로 넘기는 중');
  result.ms = performance.now() - t0;
  return result;
}

/**
 * 삼각형 파일(SKP STL 변환 쪽): 앱 열기와 같은 해석(readScene — 머리 표지가 SketchUp이 아니면 머리 덩이만, convert/meshjob.ts skpSource) →
 * 파일을 막 열었을 때 보이는 그물(559차: 앱의 「3D 파일 저장」이면 화면에서 고른 범위 req.scope) → STL·OBJ 바이트(좌표 mm) 또는 GLB(m — 재질·무늬까지). 알림은 앱 열기와 같은 것(옛 판·그릴 것 없음·일부만 읽음)
 * 560차: 단면으로 자른 모양을 고른 때(req.scope.cuts)만 자르는 조각(convert/cut.ts)을 받아 장면을 자른 뒤 같은 쓰기에 넘긴다
 */
/** 629차: 함께 고치기에서 다음 고침이 나눠 쓰는 장면 */
let held: { key: string; scene?: Scene3d; built?: Awaited<ReturnType<typeof import('../convert/cabs').runScene>>; memo: FitMemo } | null = null;
async function mesh(req: MeshRequest): Promise<MeshResult> {
  const progress = progressFor((fraction, stage) => post({ id: req.id, type: 'progress', fraction, stage }));
  // 558차: GLB 쓰기는 고른 때만 받는다(앱 열기의 워커를 늘리지 않게). 받지 못하면 해석하기 전에 끝난다
  const format = req.format;
  const glb = format === 'glb' ? await import('../convert/glbjob') : null;
  const cut = req.scope?.cuts?.length ? await import('../convert/cut') : null;
  // 563차: 판 부품 목록도 DXF 한 장을 함께 만든다
  const plates = req.scope?.plates ? await import('../convert/platesjob') : null;
  const old = req.scope?.plates?.was;
  if (plates && old) {
    // 572차: 앞 판과 견주기 — 지금 판을 읽고 놓은 다음 앞 판을 읽는다
    const r = await plates.platesVersus(req.scope!, req.name, async (which) => {
      const [file, name, from] = which === 'now' ? [req.file, req.name, 0] : ([old.file, old.name, 0.5] as const);
      // 597차: 앞 판에서 철물을 가리려면 놓인 방향이 든다
      return (await readScene(await skpSource(file), name, (f, stage) => progress(from + 0.48 * f, stage), which === 'was' && !!old.picks, true)).scene;
    });
    // 594차: 앞 판에서 뽑은 번호를 찾는다
    if (old.print && r.versus && 'rows' in r.versus) r.versus.print = await filePrint(old.file);
    return r;
  }
  const outline = format === 'dxf' && !plates ? await import('../convert/outlinejob') : null;
  // 617차: 보관한 장들로 지을 때는 파일을 읽지 않는다
  const run = req.scope?.plates?.run;
  // 629차: 함께 고치기의 다음 고침이면 앞에서 읽은 장면을 그대로 쓴다. 다른 일이면 쥔 것을 놓는다
  const key = req.scope?.plates?.hold ? JSON.stringify([req.name, req.file.size, run ?? null]) : '';
  if (held?.key !== key) held = key ? { key, memo: { sign: '', asks: [], made: [] } } : null;
  if (plates && run) {
    const { runPlates } = await import('../convert/cabs');
    progress(0.2, '모형 요소 읽는 중');
    return runPlates(run, req.name, req.scope!, plates, held ?? undefined);
  }
  if (held?.scene) return req.scope!.plates!.size ? plates!.sizedPlates(held.scene, req.name, req.scope!) : plates!.fittedPlates(held.scene, req.name, req.scope!, held.memo);
  const read = await readScene(await skpSource(req.file), req.name, (f, stage) => progress(f * (1 - WRITE_SHARE), stage), !!(glb || plates), !!(plates || outline));
  // 617차: 가구 하나를 보관할 꼴로
  if (plates && req.scope!.plates!.keep) return (await import('../convert/cabs')).keepPlates(read.scene, req.scope!);
  // 614차: 치수를 바꾼 가구
  if (plates && req.scope!.plates!.size) {
    if (held) held.scene = read.scene;
    return plates.sizedPlates(read.scene, req.name, req.scope!);
  }
  // 615차: 마감 바꾸기
  if (plates && req.scope!.plates!.finish) return plates.finishedPlates(read.scene, req.name, req.scope!);
  // 616차: 현장의 벽에 맞춘 가구
  if (plates && (req.scope!.plates!.fit || req.scope!.plates!.back)) {
    if (held) held.scene = read.scene;
    return plates.fittedPlates(read.scene, req.name, req.scope!, held?.memo);
  }
  if (plates) return plates.sceneToPlates(read.scene, req.name, req.scope!);
  if (outline) return outline.sceneToOutline(read.scene, req.name, req.scope!, cut?.cutScene);
  const { scene, scope, open } = cut ? cut.cutScene(read.scene, req.scope!, req.names?.[3]) : { scene: read.scene, scope: req.scope, open: 0 };
  const r = format === 'glb' ? await glb!.sceneToGlbFile(scene, req.name, progress, req.names, scope, req.edges) : sceneToMeshFile(scene, req.name, format as 'stl' | 'obj', progress, req.names, scope);
  return open ? { ...r, open } : r;
}

/**
 * 561차: 앞 판과 견주기 — 두 파일을 차례로 중간 모형까지만 읽고(그림은 풀지 않고 장면은 만들지 않는다 — SkpOptions.takeModel) 견주는 조각에 넘긴다.
 * 모형을 얻지 못한 파일(SketchUp 파일이 아님·옛 판·빈 파일)은 앱 열기와 같은 알림으로
 */
async function compare(req: CompareRequest): Promise<CompareAnswer> {
  const progress = progressFor((fraction, stage) => post({ id: req.id, type: 'progress', fraction, stage }));
  const { compareModels } = await import('../compare');
  let damaged = false;
  const read = async (file: Blob, rawName: string, from: number): Promise<CmpSide | ParseNotice> => {
    const name = rawName.replace(/^.*[\\/]/, '');
    let side: CmpSide | undefined;
    const { scene } = await skpFileToScene(await skpSource(file), {
      name,
      streamMin: STREAM_MIN_BYTES,
      inflate: pipeInflate(inflateWorker, pumpInflate),
      onProgress: (f, stage) => progress(from + 0.45 * f, stage),
      takeModel: (model, materials, styles) => (side = { model, materials, ...(styles ? { styles } : {}) }),
    });
    damaged ||= scene.meta?.damaged === true;
    return side ?? unsupportedNotice(scene, name) ?? emptySceneNotice(scene, name);
  };
  const was = await read(req.file, req.name, 0);
  if ('title' in was) return { refused: was };
  const now = await read(req.now, req.nowName, 0.45);
  if ('title' in now) return { refused: now };
  progress(0.92, '달라진 것을 찾는 중');
  const r = compareModels(was, now);
  if (damaged) r.damaged = true;
  return r;
}

/** 62차: 화면이 놓기 조각을 받았다고 알렸는지(DeferNotice — 받은 조각은 그 페이지에 남으므로 이 워커가 끝날 때까지 참) */
let deferOk = false;

ctx.onmessage = async (ev: MessageEvent<ParseRequest | MeshRequest | CompareRequest | DeferNotice>) => {
  const req = ev.data;
  if (req?.type === 'defer') {
    deferOk = true;
    return;
  }
  if (req?.type === 'mesh') {
    // 보내기까지 한 try 안 — 바이트를 옮기지 못해도(DataCloneError·메모리) 같은 id로 오류를 답한다(256차 꼴)
    try {
      const result = await mesh(req);
      post({ id: req.id, type: 'mesh', result }, result.data.byteLength ? [result.data] : []);
    } catch (e) {
      post({ id: req.id, type: 'error', message: failText(e) });
    }
    return;
  }
  if (req?.type === 'compare') {
    try {
      const result = await compare(req);
      post({ id: req.id, type: 'compare', result }, collectTransfers(result));
    } catch (e) {
      post({ id: req.id, type: 'error', message: failText(e) });
    }
    return;
  }
  if (!req || req.type !== 'open') return;
  let result: ParseResult;
  try {
    result = await open(req);
  } catch (e) {
    post({ id: req.id, type: 'error', message: failText(e) });
    return;
  }
  let done: ParseResponse;
  try {
    // 큰 모형은 지문을 지문 워커가 구한다(넘기면 배열이 비므로 넘기기 전에 가른다)
    done = isBigScene(result) ? { id: req.id, type: 'done', result, separatePrint: true } : { id: req.id, type: 'done', result };
    try {
      post(done, collectTransfers(result));
    } catch {
      // 이전이 막히면(드문 경우) 복사로 보낸다
      post(done);
    }
  } catch (e) {
    // 256차: 복사로도 보내지 못하면(넘길 수 없는 값 — DataCloneError) 같은 id로 오류를 답한다. 이 처리기는 async라 여기서 던지면 워커 안 약속 거부로 끝나
    // 화면 Worker의 onerror로 가지 않는다(브라우저는 잡히지 않은 동기 예외만 넘긴다) — 화면이 응답을 끝내 받지 못해 여는 중 덮개가 남았다
    post({ id: req.id, type: 'error', message: failText(e) });
    return;
  }
  if ('separatePrint' in done) return;
  // 파일 내용 지문: 결과를 보낸 뒤 덩이씩 읽으며(파일 전체를 들지 않는다). 못 구하면 null(그 파일은 안내를 기억하지 않는다)
  const digest = await filePrint(req.file);
  post({ id: req.id, type: 'print', digest }, digest ? [digest] : []);
};

// 256차: 화면이 보낸 메시지를 풀지 못하면(messageerror — 요청 id를 알 수 없고 onmessage가 불리지 않아 응답이 없다) 던진다.
// 잡히지 않은 동기 예외는 브라우저가 화면 Worker의 error 사건으로 넘겨 client.ts onerror가 기다리던 요청을 오류로 끝낸다(여는 중 덮개가 남지 않게)
ctx.onmessageerror = () => {
  throw new Error('messageerror');
};
