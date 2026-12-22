/**
 * 큰 모형의 푼 무늬 그림 놓기와 그래픽 문맥 잃음·되찾음(27차 — 코어 0.25.0, 29차에 되찾기를 바꿈. 파일을 열 때 함께 받는 조각, core.ts loadRelease).
 *
 * 놓기: 나눠 올리는 큰 모형(protocol.ts isBigScene)은 setScene(scene, { release: RELEASE_OPTIONS })로 준다. 코어는 GPU에 올린 뒤 무늬 원본
 *   (해석 워커가 손질한 ImageBitmap과 그림 바이트 data)을 닫고 지운다. 앱은 그 전에 무늬마다 원래 그림 바이트를 Blob으로 쥐어 둔다(prepareRelease).
 *   워커가 색을 바꾼 무늬는 푼 그림이 바이트와 다른 그림이라 바이트를 장면에서 미리 빼 두고(되찾을 때 다시 손질), 나머지(코어가 푸는 JPEG·알파 없는 PNG,
 *   워커가 알파를 잰 무늬)는 되찾을 때 그 바이트를 코어에 그대로 다시 준다(raw — 코어는 처음과 같은 한도로 푼다. 41차).
 *   40차까지는 나머지의 바이트를 장면에 두어(textures: 'bitmap') 되찾을 때 코어가 스스로 다시 풀었다 — 165 MB 표본에서 화면의 ArrayBuffer 27.3 MB를
 *   문서를 연 동안 들었다. Blob은 렌더러의 형식 배열이 아니라 브라우저가 따로 들고(큰 것은 디스크로 내보낼 수 있다), 재질 목록 견본 주소가
 *   같은 바이트(같은 폴더의 그림)면 그 주소를 이 Blob으로 바꿔 브라우저도 한 벌만 든다.
 *   법선·무늬 좌표는 놓지 않는다(29차): 해석 워커가 작은 정수 배열로 줄인 것(28차 — 165 MB 표본에서 23.8 MB)을 장면에 두면 문맥을 되찾을 때
 *   코어가 그대로 다시 올린다(코어 README 0.25.0 "주지 않으면 장면 배열을 붙잡고 문맥 복구 때 그대로 다시 올린다").
 *   27·28차는 둘 다 놓았다가 되찾을 때 같은 파일을 해석 워커로 다시 풀어 받았다(20~40초, 그 워커 heap 260~412 MB — 렌더러 최고치가 처음 열 때만큼 오름).
 *   이제 되찾을 때 파일을 읽지 않으므로 파일이 바뀌거나 지워져도, 주소로 받은 파일(메모리의 Blob)도 놓고 되찾는다. 작은 모형은 놓지 않는다.
 *   앱은 장면의 무늬 원본(푼 그림·색 바꾼 무늬의 바이트)을 읽지 않는다(고르기·측정·안내·단면·그림 저장은 위치·색인만 — 27차에 찾아 봄).
 *
 * 문맥 잃음·되찾음(ContextWatch — 놓기와 무관하게 모든 문서): 잃으면 짧은 안내를 보이고, 되찾으면(코어가 위치·색·법선·무늬 좌표로 다시 올리기 시작한 뒤)
 *   라벨 가림 판정을 다시 한다. 코어가 다시 달라는 무늬 가운데 쥐어 둔 색 바꾼 무늬는 작은 손질 워커(worker/recolor.worker.ts)가
 *   처음 열 때와 같은 손질로 다시 그림을 만들어 restoreTexture로 주고 워커를 끝낸다. 나머지 쥐어 둔 무늬는 Blob의 바이트를 읽어 그대로 준다
 *   (한 번에 RAW_RESTORE_LANES장까지 — 코어가 받는 대로 푸므로 코어가 스스로 풀 때와 같은 수만큼). 그동안 그 무늬 면은 평균색이다.
 *   손질하지 못하면(62차부터 워커가 실패하면 화면에서 한 번 더 해 본 뒤) 평균색으로 그린다고 알린다. 손질하는 동안 또 잃으면 받은 그림을 쥐었다가 되찾을 때 준다.
 *   안내는 코어가 다시 올리기를 다 마쳤다고 알릴 때(코어 0.29.0 onContextRestoreDone — 나눠 올리기, 앱이 다시 줄 것, 코어가 장면의 그림 바이트를
 *   다시 풀어 올리기까지 모두) 거둔다(30차). 29차까지는 되찾음 알림(또는 앱이 다 준 때)에 거둬, 놓아 올린 큰 모형은 코어가 남은 무늬를 다시 푸는 동안에도
 *   안내 없이 무늬 면이 평균색이었다. 놓아 올린 문서는 그동안 무늬를 다시 준비한다고 알리고(RESTORE_TITLE), 그 밖의 문서는 잃음 안내를 그대로 둔다
 *   (코어가 쥔 그림으로 곧 끝난다 — 무늬가 없으면 되찾음 알림 바로 뒤에 끝 알림이 온다).
 *
 * 처음 열 때 미룬 색 바꾸기(61차 — 코어 0.38.0 Texture3d.pending ↔ restoreTexture): 큰 모형은 해석 워커가 알파를 잴 필요 없는 색 바꾸기
 *   (그림 머리에 알파 칸이 없는 무늬)를 손질하지 않고 pending으로 넘긴다(바이트는 deferredData). 놓기 준비가 그 바이트를 색 바꾼 무늬로 쥐고,
 *   setSource 뒤 ContextWatch.fill이 같은 손질 워커로 손질해(견본 PNG까지 — 해석 워커와 같은 그림) restoreTexture로 주고 재질 목록 견본을 바꾼다.
 *   그동안 그 무늬 면은 그물 색(평균색)이고 알림은 띄우지 않는다. 165 MB 표본에서 해석 워커가 결과를 보내기 전 손질 57장 가운데 48장이 이 몫이었다
 *
 * 받기 실패 대비(62차): 61차는 놓기 조각이나 손질 워커를 받지 못하거나 워커가 멈추면 미룬 무늬가 평균색으로 남았다(원래 색 그림은 틀린 색이라 그리지 않는다).
 *   - 놓기 조각: 해석 워커는 화면이 이 조각을 받았다고 알린 뒤에만 미룬다(protocol.ts DeferNotice) — 받지 못하면 예전처럼 워커가 손질해 넘긴다.
 *   - 손질 워커: 만들지 못하거나(스크립트를 받지 못함 등) 오류·멈춤으로 끝나면 같은 손질(worker/textures.ts recolorTextures — 같은 한도·견본)을
 *     화면에서 한다(recolorHere — 이 조각에 함께 실어 조각을 받았으면 늘 있다). 문맥 복구 길도 같다. 워커가 손질해 보냈는데 빠진 무늬(그림을 풀지 못함)는
 *     해석 워커가 손질하지 못한 무늬를 빼던 것과 같이 평균색으로 둔다
 *
 * 알파를 재는 무늬도 첫 그림 뒤로(103차 — 코어 0.95.0 setTexture): 61차는 알파 칸이 있는 무늬(색 바꾸기·알파 재기)를 해석 워커가 첫 그림 앞에서 손질했다
 *   (코어가 반투명 차례를 setScene 때 정해 restoreTexture로는 alpha를 줄 수 없었다). 이제 손질할 무늬 모두를 pending으로 장면부터 올리고, 손질 결과를
 *   setTexture(id, { bitmap, alpha })로 준다 — 잰 alpha가 참이면 코어가 그 그물을 반투명 차례로 옮기고 그림자에서 뺀다(해석 워커가 장면에 적던 alpha와 같은 규칙).
 *   손질한 그림이 없는 알파 재기만 무늬(투명 화소를 쓰지 않음 — plain)는 쥔 바이트를 alpha 거짓으로 준다(해석 워커가 바이트 그대로 두던 무늬).
 *   코어가 alpha를 정한 알파 재기만 무늬는 그 뒤 raw다(문맥 복구 때 바이트 그대로 — 41차 길, 코어는 정한 alpha를 지킨다). 색 바꾸기 무늬는 예전처럼 다시 손질한다.
 *   주는 동안(무늬마다 코어가 풀어 올리기를 기다림) 새 문서로 바뀌면 남은 그림은 닫고 주지 않는다(문서 판 번호 — 같은 무늬 id를 기다리는 새 문서에 앞 문서의 그림이 가지 않게)
 */
import type { ContextRestoreNeed, TextureSource, TextureUpdate } from 'opencad-viewer3d';
import { TEXTURE_LIMIT } from 'opencad-viewer3d/texture';
import type { Scene3d } from 'opencad-viewer3d/types';
import type { SkpTextureInfo } from '../index';
import { needsDecode, recolorTextures } from '../worker/textures';
import type { DocImages } from './doc';
import type { DeferredTexture, HeldTexture, RecolorRequest, RecolorResponse, RecolorResult } from './protocol';

/**
 * 큰 모형을 올릴 때 코어에 주는 놓기 선택: 무늬 원본(푼 그림과 그림 바이트 — 앱이 Blob으로 쥐었다가 되찾을 때 다시 준다).
 * 법선·무늬 좌표는 장면에 둔다(되찾을 때 코어가 그대로 다시 올린다)
 */
export const RELEASE_OPTIONS = { textures: true } as const;

/** 되찾을 때 바이트 그대로 다시 주는 무늬를 한 번에 몇 장까지 줄지(코어가 장면의 바이트를 스스로 풀 때의 수 — 코어 TEXTURE_DECODES) */
export const RAW_RESTORE_LANES = 4;

/** 문맥을 잃었을 때 */
export const CONTEXT_LOST_TITLE = '3D 그래픽을 다시 준비하는 중입니다';
export const CONTEXT_LOST_TEXT = '브라우저가 그래픽 장치를 잠시 놓았습니다. 되찾는 대로 모형을 다시 그립니다.';
/**
 * 480차(WebGL 규격 — 문맥 되돌림은 「Await a restorable drawing buffer」로 기한이 없어 브라우저가 끝내 되돌려 주지 않을 수 있다): 잃은 뒤 이만큼 되찾지 못하면
 * 잃음 안내 글을 할 일로 바꾼다(전에는 「되찾는 대로」가 끝까지 남아 할 일 안내가 없었다). 되찾거나 없애면 시계를 거두고, 잃을 때마다 새로 건다
 */
export const CONTEXT_STUCK_MS = 10_000;
export const CONTEXT_STUCK_TEXT = '브라우저가 그래픽 장치를 아직 되돌려 주지 않았습니다. 계속 이대로면 페이지를 새로 고친 뒤 파일을 다시 여세요.';
/** 놓아 올린 문서: 되찾은 뒤 무늬를 다 올릴 때까지(앱이 쥐어 둔 색 바꾼 무늬를 다시 손질하고 코어가 놓은 그림을 다시 푸는 동안 — 30차부터 코어 끝 알림까지) */
export const RESTORE_TITLE = '무늬를 다시 준비하는 중입니다';
export const RESTORE_TEXT = '메모리를 아끼려고 놓아 둔 무늬 그림을 다시 만듭니다. 그동안 그 무늬 면은 평균색으로 보입니다.';
/** 다시 손질하지 못했을 때 */
export const RESTORE_FAIL_TITLE = '무늬 일부를 다시 준비하지 못했습니다';
export const RESTORE_FAIL_TEXT = '그 무늬 면은 평균색으로 그립니다. 파일을 다시 열면 돌아옵니다.';

/**
 * 놓기 전(setScene 앞): 그림 바이트가 있는 무늬마다 그 바이트를 Blob으로 쥐어 돌려준다(코어가 올린 뒤 지우므로 되찾을 때 다시 줄 것).
 * - 워커가 색을 바꾼 무늬(푼 그림이 바이트와 다른 그림): 바이트를 장면에서 뺀다(되찾을 때 다시 손질 — 재질 목록 견본은 워커가 따로 만든 바꾼 색 PNG).
 * - 나머지(raw): 바이트는 코어가 처음 올릴 때 풀어야 하므로 장면에 둔다(코어가 올린 뒤 지운다). 재질 목록 견본 주소가 같은 폴더의 그림
 *   (해석기는 그 그림 바이트 배열을 그대로 무늬에 쓴다 — 폴더마다 그림 하나)이면 아직 그리기 전이므로 그 주소를 이 Blob의 주소로 바꾼다(브라우저가 한 벌만 든다).
 *   PBR 그림(55차 — meta.textures의 pbr)도 raw로 쥐지만 견본 주소는 바꾸지 않는다(같은 폴더의 색 그림이 견본이다).
 * Blob은 화면의 형식 배열이 아니라 브라우저가 따로 들고(큰 것은 디스크로 내보낼 수 있다), 손질 워커에 복사 없이 넘어간다.
 * 61차: 해석 워커가 첫 그림 뒤로 미룬 손질(pending — 바이트는 deferredData, protocol.ts DeferredTexture)도 손질할 무늬(raw 아님)로 쥔다
 *   (코어는 그 무늬를 기다리며 그물 색으로 그리고, ContextWatch.fill이 손질해 준다 — 색 바꾼 무늬의 재질 목록 견본도 그때 바꾼다).
 *   103차: 알파를 재는 무늬도 미루므로 함께 쥔다. 알파 재기만 무늬의 견본은 원래 그림(같은 바이트)이라 raw처럼 견본 주소를 쥔 Blob으로 바꾼다
 */
export function prepareRelease(d: { scene: Pick<Scene3d, 'textures' | 'meta'>; images?: DocImages | null }): HeldTexture[] {
  const scene = d.scene;
  const infos = new Map(((scene.meta?.textures ?? []) as SkpTextureInfo[]).map((t) => [t.id, t] as const));
  const held: HeldTexture[] = [];
  if (d.images) sceneImages.set(scene, d.images);
  for (const t of (scene.textures ?? []) as DeferredTexture[]) {
    const info = infos.get(t.id);
    if (t.deferredData && info && needsDecode(info)) {
      const blob = new Blob([t.deferredData as BlobPart], t.mime ? { type: t.mime } : {});
      held.push({ id: t.id, blob, info });
      delete t.deferredData;
      if (!info.colorize && !info.pbr) swapSwatch(d.images, info.folder, blob);
      continue;
    }
    if (!t.data?.length || !info) continue;
    const blob = new Blob([t.data as BlobPart], t.mime ? { type: t.mime } : {});
    if (t.bitmap && info.colorize) {
      held.push({ id: t.id, blob, info });
      delete t.data;
    } else {
      held.push({ id: t.id, blob, info, raw: true });
      // PBR 그림(55차 — 법선·거칠기·금속, 108차 가림)은 같은 재질 폴더라도 견본 그림이 아니다
      if (!info.pbr) swapSwatch(d.images, info.folder, blob);
    }
  }
  return held;
}

/** 61차: 놓아 올린 장면 → 그 문서의 그림(prepareRelease가 적는다 — 첫 그림 뒤로 미룬 손질의 재질 목록 견본을 바꿀 때) */
const sceneImages = new WeakMap<object, DocImages>();

/**
 * 61차: 첫 그림 뒤로 미룬 손질이 만든 색 바꾼 견본 PNG로 재질 목록 견본 주소를 바꾼다(해석 워커가 하던 견본 바꾸기 — 그 전까지는 원래 색 그림).
 * 이미 그린 재질 목록의 견본 그림(img)도 새 주소로 바꾼다(앞 주소는 푼다). 바꾼 수를 돌려준다
 */
export function swapSwatches(images: DocImages | null | undefined, list: readonly { folder: string; png: Uint8Array }[]): number {
  let n = 0;
  for (const s of list) {
    const old = images?.materials.get(s.folder)?.url;
    if (!old || !swapSwatch(images, s.folder, new Blob([s.png as BlobPart], { type: 'image/png' }))) continue;
    n++;
    const url = images!.materials.get(s.folder)!.url;
    if (typeof document !== 'undefined') for (const img of document.querySelectorAll('img')) if (img.getAttribute('src') === old) img.src = url;
  }
  return n;
}

/** 재질 목록 견본 주소를 쥔 Blob의 주소로(앞 주소는 풀고 문서를 닫을 때 풀 주소 목록도 바꾼다). 바꿨으면 true */
function swapSwatch(images: DocImages | null | undefined, folder: string, blob: Blob): boolean {
  const m = images?.materials.get(folder);
  if (!images || !m || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  let url: string;
  try {
    url = URL.createObjectURL(blob);
  } catch {
    // 259차: 주소를 만들지 못하면(메모리) 원래 색 견본을 그대로 둔다 — 던지면 손질 결과 주기(apply)가 거부로 끝나 색 바꾼 무늬를 주지 못하고 잡히지 않은 거부가 났다
    return false;
  }
  const i = images.urls.indexOf(m.url);
  try {
    URL.revokeObjectURL(m.url);
  } catch {
    /* 이미 풀렸다 */
  }
  if (i >= 0) images.urls[i] = url;
  else images.urls.push(url);
  m.url = url;
  return true;
}

/** 문맥 복구용 손질 워커 만들기(시험은 가짜를 준다) */
export type WorkerFactory = () => Worker;

const newRecolorWorker: WorkerFactory = () => new Worker(new URL('../worker/recolor.worker.ts', import.meta.url), { type: 'module', name: 'opencad-skp-recolor' });

/** 62차: 손질 워커로 손질하지 못했을 때 같은 손질을 화면에서 하기(시험은 가짜를 준다) */
export type HereRecolor = (req: Omit<RecolorRequest, 'id' | 'type'>) => Promise<RecolorResult>;

/**
 * 손질 워커(recolor.worker.ts)와 같은 손질을 화면 스레드에서(한도·견본 선택도 그 워커와 같게 — 같은 그림·견본이 나온다).
 * 무늬 하나씩 풀기를 기다리는 사이 화면이 쉰다(색 바꾸기 계산은 무늬 하나만큼 — 165 MB 표본 48장 34.6 Mpx 합이 Node에서 0.2초 남짓)
 */
const recolorHere: HereRecolor = (req) =>
  recolorTextures(req.textures, req.textureLimit && req.textureLimit > 0 ? req.textureLimit : TEXTURE_LIMIT, { swatches: !!req.swatches });

/** 다시 손질 하나: 다 받거나 실패하거나 멈추면 워커를 끝낸다 */
export interface RecolorJob {
  readonly done: Promise<RecolorResult>;
  cancel(): void;
}

/** 62차: 화면에서 하는 다시 손질 하나(recolorJob과 같은 꼴). 멈추면 거부하고, 하던 손질이 끝나 받은 그림은 닫는다 */
export function hereJob(here: HereRecolor, req: Omit<RecolorRequest, 'id' | 'type'>): RecolorJob {
  let stopped = false;
  let fail: (e: Error) => void = () => undefined;
  const done = new Promise<RecolorResult>((resolve, reject) => {
    fail = (e) => {
      stopped = true;
      reject(e);
    };
    let p: Promise<RecolorResult>;
    try {
      p = here(req);
    } catch (e) {
      fail(e instanceof Error ? e : new Error(String(e)));
      return;
    }
    p.then(
      (res) => (stopped ? dropResult(res) : resolve(res)),
      (e: unknown) => fail(e instanceof Error ? e : new Error(String(e))),
    );
  });
  done.catch(() => undefined);
  return { done, cancel: () => fail(new Error('cancelled')) };
}

export function recolorJob(make: WorkerFactory, req: Omit<RecolorRequest, 'id' | 'type'>): RecolorJob {
  let w: Worker | null = null;
  let fail: (e: Error) => void = () => undefined;
  const end = (): void => {
    if (!w) return;
    w.onmessage = null;
    w.onerror = w.onmessageerror = null;
    w.terminate();
    w = null;
  };
  const done = new Promise<RecolorResult>((resolve, reject) => {
    fail = (e) => {
      end();
      reject(e);
    };
    try {
      w = make();
    } catch (e) {
      fail(e instanceof Error ? e : new Error(String(e)));
      return;
    }
    w.onmessage = (ev: MessageEvent<RecolorResponse>) => {
      const m = ev.data;
      if (!m || m.id !== 1) return;
      if (m.type === 'recolored') {
        end();
        resolve(m.result);
      } else if (m.type === 'error') fail(new Error(m.message));
    };
    // 256차: 워커가 보낸 메시지를 풀지 못해도(messageerror — 그 응답은 오지 않는다) 죽었을 때와 같은 길로
    w.onerror = w.onmessageerror = (ev: Event) => {
      ev.preventDefault();
      fail(new Error((ev as ErrorEvent).message || 'recolor worker stopped'));
    };
    const msg: RecolorRequest = { id: 1, type: 'recolor', ...req };
    try {
      w.postMessage(msg);
    } catch (e) {
      fail(e instanceof Error ? e : new Error(String(e)));
    }
  });
  done.catch(() => undefined);
  return { done, cancel: () => fail(new Error('cancelled')) };
}

/** 쓰지 않는 손질한 그림 하나를 닫는다 */
function closeBitmap(b: ImageBitmap): void {
  try {
    b.close();
  } catch {
    /* 이미 닫혔다 */
  }
}

/**
 * 103차: 코어가 손질 결과를 받아 alpha를 정한 알파 재기만 무늬는 raw로 — 그 뒤 문맥을 되찾을 때 쥔 바이트를 그대로 준다
 * (41차에 해석 워커가 알파만 잰 무늬와 같은 길, 코어는 setTexture로 정한 alpha를 지킨다). 색 바꾸기 무늬는 늘 다시 손질한다
 */
function settle(h: HeldTexture | undefined): void {
  if (h && !h.info.colorize && h.info.alphaPossible) h.raw = true;
}

/** 받은 것을 쓰지 않을 때: 손질한 그림을 닫는다 */
function dropResult(res: RecolorResult | null): void {
  for (const t of res?.textures ?? []) closeBitmap(t.bitmap);
}

/** ContextWatch가 쓰는 뷰어(코어 Viewer3d의 일부) */
export interface WatchViewer {
  readonly scene: Scene3d | null;
  readonly restoreNeed: ContextRestoreNeed | null;
  /** 코어 0.29.0: 잃은 뒤 다시 올리기가 아직 끝나지 않았는지(잃는 순간 true, 끝 알림 직전 false) */
  readonly restorePending: boolean;
  onContextLost(cb: () => void): () => void;
  onContextRestore(cb: (need: ContextRestoreNeed) => void | Promise<unknown>): () => void;
  /** 코어 0.29.0: 되찾은 뒤 다시 올리기를 다 마쳤을 때(나눠 올리기·앱이 다시 줄 것·무늬 다시 풀기 — 앱이 주지 않은 것이 남으면 오지 않는다) */
  onContextRestoreDone(cb: () => void): () => void;
  /** 쥔 바이트 그대로 다시 주기(raw — 기다리는 무늬만 받는다, alpha는 장면 값·앞서 정한 값 그대로) */
  restoreTexture(id: string, src: TextureSource): Promise<boolean>;
  /** 103차(코어 0.95.0): 손질한 그림과 잰 alpha 주기(첫 그림 뒤로 미룬 손질·문맥 복구 뒤 다시 손질 — 코어가 alpha로 반투명 차례·그림자를 다시 정한다) */
  setTexture(id: string, src: TextureUpdate): Promise<boolean>;
  /** 481차: 3D 보기 캔버스(잃은 동안 그 바로 앞에 인쇄용 한 줄 — printNote) */
  readonly canvas?: HTMLCanvasElement;
}

/** 앱 쪽 안내(알림 보이기·우리 알림이 떠 있으면 거두기)와 라벨·치수 끝 표시 가림 판정 다시 하기 */
export interface ContextUi {
  show(kind: 'info' | 'warn', title: string, text: string): void;
  hide(): void;
  refresh(): void;
}

/** 놓아 올린 문서: 장면, 쥐어 둔 색 바꾼 무늬(prepareRelease), 처음 열 때의 무늬 한도 */
export interface ReleaseSource {
  scene: Scene3d;
  textures: readonly HeldTexture[];
  textureLimit: number;
}

/**
 * ok: 그대로 · lost: 잃음 · restoring: 되찾고 다시 올리는 중(쥐어 둔 무늬를 다시 손질하거나 코어가 무늬를 다시 풀어 올리는 중 — 코어 끝 알림까지) ·
 * partial: 다시 손질하지 못해 그 무늬를 평균색으로 그리는 중
 */
export type GraphicsState = 'ok' | 'lost' | 'restoring' | 'partial';

/** 마지막으로 놓은 것을 다시 준 기록(되찾은 때부터 다 준 때까지 ms, 받은 무늬 수, 남은 것 수) */
export interface RestoreRecord {
  ms: number;
  textures: number;
  left: number;
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class ContextWatch {
  state: GraphicsState = 'ok';
  last: RestoreRecord | null = null;
  private src: ReleaseSource | null = null;
  private job: RecolorJob | null = null;
  /** 바이트 그대로 다시 주는 중인 것(41차 — 거두면 cancelled). 끝나거나 거두면 null */
  private raw: { cancelled: boolean } | null = null;
  /** 이번 다시 주기에서 아직 끝나지 않은 몫(다시 손질·바이트 그대로)과 그동안 받은 무늬 수, 시작한 때 */
  private parts = 0;
  private given = 0;
  private t0 = 0;
  /** 다시 손질하는 동안 또 잃었을 때 받은 것(되찾으면 준다) */
  private stash: { src: ReleaseSource; res: RecolorResult } | null = null;
  /** 새 파일을 여는 동안 멈춘 다시 주기(열기가 실패하면 resume) — 'fill'이면 처음 열 때 미룬 손질 */
  private paused: false | 'restore' | 'fill' = false;
  /** 61차: 처음 열 때 미룬 손질을 주는 중(fill — 알림 없이). 잃거나 거두면 문맥 복구 길이 잇는다 */
  private filling = false;
  /**
   * 62차: 재질 목록 견본을 아직 바꾸지 못한 문서(미룬 손질을 시작했고 견본을 받지 못함). 그 사이 문맥을 잃어 문맥 복구 길이 손질을 이으면
   * 그 손질도 견본을 묻는다(61차는 견본 없이 손질해 견본이 원래 색 그림으로 남았다)
   */
  private owed: ReleaseSource | null = null;
  /** 103차: 문서 판 번호(setSource마다 하나 오른다) — 손질 결과를 주는 동안 문서가 바뀌면 남은 그림을 주지 않는다(apply) */
  private gen = 0;
  /** 261차: 다시 주기 차례(fill·start마다 하나 오른다) — 손질 결과를 주는 사이 또 잃었다 되찾으면 앞 차례의 결과 주기가 늦게 끝나 새 차례 몫을 끝내지 않게 */
  private round = 0;
  /** 480차: 잃은 뒤 할 일 안내로 바꾸는 시계와 지금 잃음 안내 글(새 문서가 다시 띄울 때도 같은 글) */
  private stuck: ReturnType<typeof setTimeout> | undefined;
  private lostText = CONTEXT_LOST_TEXT;
  /** 481차: 잃은 동안 캔버스 바로 앞의 인쇄용 한 줄(화면에서는 숨김 — styles.css .gl-print-note) */
  private note: HTMLElement | null = null;
  private readonly offs: (() => void)[];

  constructor(
    private readonly v: WatchViewer,
    private readonly ui: ContextUi,
    private readonly makeWorker: WorkerFactory = newRecolorWorker,
    private readonly here: HereRecolor = recolorHere,
  ) {
    this.offs = [v.onContextLost(() => this.lost()), v.onContextRestore((need) => this.restored(need)), v.onContextRestoreDone(() => this.done())];
  }

  /** 새 문서마다: 놓아 올렸으면 그 장면과 쥐어 둔 무늬(아니면 null). 앞 문서의 다시 손질은 거둔다 */
  setSource(src: ReleaseSource | null): void {
    this.gen++;
    this.job?.cancel();
    this.job = null;
    this.stopRaw();
    dropResult(this.stash?.res ?? null);
    this.stash = null;
    this.paused = false;
    this.filling = false;
    this.owed = null;
    this.src = src;
    if (this.state !== 'lost') this.state = 'ok';
    // 299차: 잃은 동안 연 새 문서 — 앱은 새 문서마다 앞 문서의 알림을 닫고 먼저 앞 문서를 거둔다(app.ts setDoc closeNotice → setSource(null)).
    // 그때 잃음 안내를 다시 띄운다(전에는 새 문서가 빈 3D 보기에 아무 안내 없이 되찾을 때까지 남았다). 놓아 올린 문서의 둘째 부름(src)은 이미 떠 있어 다시 띄우지 않는다
    else if (!src) this.ui.show('info', CONTEXT_LOST_TITLE, this.lostText);
    // 61차: 해석 워커가 첫 그림 뒤로 미룬 색 바꾸기가 있으면 곧바로 손질해 준다
    if (src) this.fill();
  }

  /**
   * 61차: 처음 열 때 해석 워커가 첫 그림 뒤로 미룬 손질(Texture3d.pending — 쥐어 둔 손질 무늬 가운데 코어가 기다리는 것, 103차부터 알파를 재는 무늬까지)을 손질 워커로
   * 손질해 setTexture로 준다(setSource 바로 뒤 — apply). 알림 없이 — 그동안 그 무늬 면은 그물 색(평균색)이다. 62차: 워커로 손질하지 못하면 화면에서 같은 손질을 한다(recolor) —
   * 그래도 못 한 무늬(그림을 풀지 못함)는 평균색이다(해석 워커가 손질하지 못한 무늬를 빼던 것과 같은 모습).
   * 손질한 재질 목록 견본은 swapSwatches로 바꾼다. 그 사이 문맥을 잃으면 문맥 복구 길(start)이 이어받는다(받은 손질은 쥐었다가 되찾을 때 준다)
   */
  fill(): void {
    const src = this.src;
    if (!src || !this.shows(src) || this.job || this.raw || this.state !== 'ok') return;
    const want = new Set(this.v.restoreNeed?.textures ?? []);
    const list = src.textures.filter((t) => !t.raw && want.has(t.id));
    if (!list.length) return;
    this.filling = true;
    this.owed = src;
    this.t0 = now();
    this.round++;
    this.parts = 1;
    this.given = 0;
    this.recolor(src, list, true);
  }

  /** 지금 문서가 놓아 올린 것인지 */
  get released(): boolean {
    return !!this.src && this.shows(this.src);
  }

  /** 새 파일을 여는 동안 다시 손질·다시 주기를 멈춘다(해석과 겹치지 않게) */
  pause(): void {
    if (!this.job && !this.raw) return;
    this.job?.cancel();
    this.job = null;
    this.stopRaw();
    this.paused = this.filling ? 'fill' : 'restore';
    this.filling = false;
  }

  /**
   * 뷰어가 지금 그 문서를 보이는지. 561차: 앞 판과 견주기가 그물을 더하고 빼면 코어의 장면은 새 객체가 되고 무늬 목록만 그대로다 — 장면 객체만 견주면
   * 견주는 동안이나 끝난 뒤 그래픽 문맥을 되찾았을 때 무늬를 돌려주지 않아 평균색으로 남았다
   */
  private shows(src: ReleaseSource): boolean {
    const s = this.v.scene;
    return s === src.scene || (!!s?.textures && s.textures === src.scene.textures);
  }

  private stopRaw(): void {
    if (this.raw) this.raw.cancelled = true;
    this.raw = null;
  }

  /** 열기가 실패해 그 문서가 그대로면 멈춘 다시 손질을 잇는다 */
  resume(): void {
    if (!this.paused) return;
    const fill = this.paused === 'fill';
    this.paused = false;
    if (fill) return this.fill();
    const need = this.v.restoreNeed;
    if (need && this.state !== 'lost') this.start(need);
  }

  dispose(): void {
    for (const off of this.offs) off();
    clearTimeout(this.stuck);
    this.printNote(null);
    // 299차: 없애는 거두기는 잃은 동안이어도 잃음 안내를 다시 띄우지 않는다(setSource)
    this.state = 'ok';
    this.setSource(null);
  }

  private lost(): void {
    this.state = 'lost';
    // 미룬 손질을 주던 중이면 되찾을 때 문맥 복구 길(start)이 잇는다(받은 손질은 쥐었다가 준다)
    this.filling = false;
    this.lostText = CONTEXT_LOST_TEXT;
    clearTimeout(this.stuck);
    this.stuck = setTimeout(() => {
      if (this.state !== 'lost') return;
      this.lostText = CONTEXT_STUCK_TEXT;
      this.printNote(CONTEXT_STUCK_TEXT);
      this.ui.show('info', CONTEXT_LOST_TITLE, CONTEXT_STUCK_TEXT);
    }, CONTEXT_STUCK_MS);
    this.printNote(CONTEXT_LOST_TEXT);
    this.ui.show('info', CONTEXT_LOST_TITLE, CONTEXT_LOST_TEXT);
  }

  /**
   * 481차: 잃은 동안 브라우저 인쇄의 빈 3D 칸에 까닭 한 줄 — 278차가 알림을 종이에서 빼서 빈 칸만 찍혔다(MDN: 인쇄에 낼 것은 @media print 규칙으로).
   * 캔버스 바로 앞에 둔다(styles.css — 화면에서는 숨기고 인쇄에서만 이 줄을 보이며 뒤의 빈 캔버스를 숨김). null이면 거둔다
   */
  private printNote(text: string | null): void {
    const cv = this.v.canvas;
    if (!text || !cv?.parentElement) {
      this.note?.remove();
      this.note = null;
      return;
    }
    this.note ??= document.createElement('p');
    this.note.className = 'gl-print-note';
    // 화면 읽기에는 같은 글의 알림이 있다 — 종이용 줄은 접근성 나무에서 뺀다(화면 CSS도 숨김)
    this.note.setAttribute('aria-hidden', 'true');
    this.note.textContent = text;
    if (this.note.nextElementSibling !== cv) cv.before(this.note);
  }

  private restored(need: ContextRestoreNeed): void {
    clearTimeout(this.stuck);
    this.printNote(null);
    this.ui.refresh();
    // 안내는 코어 끝 알림(done)에 거둔다 — 그때까지 다시 올리는 중
    this.state = 'restoring';
    if (!need.meshes.length && !need.textures.length) {
      // 앱이 줄 것이 없다. 놓아 올린 문서는 코어가 놓은 그림을 다시 푸는 동안 무늬를 다시 준비한다고 알리고, 그 밖의 문서는 잃음 안내를 그대로 둔다
      // (무늬가 없으면 이 알림 바로 뒤에 끝 알림이 와 곧 거둔다)
      if (this.released) this.ui.show('info', RESTORE_TITLE, RESTORE_TEXT);
      return;
    }
    this.start(need);
  }

  /**
   * 코어가 되찾은 뒤 다시 올리기를 다 마쳤다(0.29.0 onContextRestoreDone — 앱이 다 줬고 코어가 무늬까지 다 풀어 올림): 안내를 거둔다.
   * 다시 올리는 중이 아니면(새 문서·평균색 안내·다시 잃음) 그대로
   */
  private done(): void {
    if (this.state !== 'restoring' || this.job || this.raw) return;
    this.state = 'ok';
    this.ui.hide();
  }

  /**
   * 쥐어 둔 무늬 가운데 코어가 바라는 것을 다시 주기 시작한다(바라는 것을 쥐지 않았으면 바로 알린다).
   * 바이트 그대로 줄 것(raw)은 곧바로 주고, 색 바꾼 무늬는 다시 손질한다 — 앞서 또 잃는 동안 손질해 쥔 것이 있으면 그것을, 잃기 전에 시작한 손질이
   * 아직 돌면 그 결과를 준다(워커를 새로 띄우지 않는다). 두 몫이 다 끝나면 finish
   */
  private start(need: ContextRestoreNeed): void {
    const src = this.src;
    const want = new Set(need.textures);
    const held = src && this.shows(src) ? src.textures.filter((t) => want.has(t.id)) : [];
    const st = this.stash;
    this.stash = null;
    this.stopRaw();
    this.t0 = now();
    this.round++;
    this.parts = 0;
    this.given = 0;
    const raw = held.filter((t) => t.raw);
    const recolor = held.filter((t) => !t.raw);
    const stashed = st && src && st.src === src && this.shows(src) && recolor.length ? st : null;
    if (st && st !== stashed) dropResult(st.res);
    if (!src || !held.length) {
      this.finish(src, 0);
      return;
    }
    this.state = 'restoring';
    this.ui.show('info', RESTORE_TITLE, RESTORE_TEXT);
    if (raw.length) {
      this.parts++;
      this.giveRaw(src, raw);
    }
    if (!recolor.length) return;
    this.parts++;
    // 앞서 다시 손질해 쥐고 있던 것을 바로 준다
    if (stashed) void this.apply(src, stashed.res);
    // 앞서 잃기 전에 시작한 다시 손질이 아직 돈다 — 끝나면 준다(62차: 견본을 아직 못 바꾼 문서는 견본도 묻는다)
    else if (!this.job) this.recolor(src, recolor, this.owed === src);
  }

  /**
   * 손질 워커로 손질한다. 62차: 워커로 손질하지 못하면(만들기·스크립트 받기 실패, 오류, 멈춤) 같은 손질을 화면에서 한 번 더 한다(here) —
   * 그래도 못 하면 그 몫은 0장(fill은 평균색, 문맥 복구는 평균색 안내). 잃은 동안 실패하면 되찾을 때 문맥 복구 길이 처음(워커)부터 다시 한다
   */
  private recolor(src: ReleaseSource, list: readonly HeldTexture[], swatches = false, onMain = false): void {
    const req = {
      textures: list.map((t) => ({ id: t.id, blob: t.blob, info: t.info })),
      textureLimit: src.textureLimit,
      ...(swatches ? { swatches: true } : {}),
    };
    const job = onMain ? hereJob(this.here, req) : recolorJob(this.makeWorker, req);
    this.job = job;
    job.done.then(
      (res) => {
        if (this.job !== job || this.src !== src || !this.shows(src)) return dropResult(res);
        this.job = null;
        // 다시 손질하는 동안 또 잃었다 — 되찾으면 준다
        if (this.state === 'lost') this.stash = { src, res };
        else void this.apply(src, res);
      },
      () => {
        if (this.job !== job) return;
        this.job = null;
        if (this.state === 'lost') return;
        if (onMain || this.src !== src || !this.shows(src)) this.partDone(src, 0);
        else this.recolor(src, list, swatches, true);
      },
    );
  }

  /**
   * 손질 결과를 코어에 준다. 103차(코어 0.95.0): setTexture로 같은 id에 — 잰 alpha가 있으면 그림과 함께(코어가 반투명 차례·그림자를 다시 정한다), 없으면 그림만
   * (색만 바꾸는 무늬 — alpha는 장면 값 그대로, 61·62차의 restoreTexture와 같다). plain(손질한 그림이 없는 알파 재기만 무늬)은 쥔 바이트를 alpha 거짓으로.
   * 무늬마다 코어가 풀어 올리기를 기다리므로 그 사이 새 문서로 바뀔 수 있다 — 문서 판 번호(gen)가 바뀌었거나 뷰어 장면이 그 문서가 아니면 남은 그림은 닫고 주지 않는다
   * (같은 무늬 id를 기다리는 새 문서에 앞 문서의 그림이 가지 않게 — 102차까지는 이어서 줬다)
   */
  private async apply(src: ReleaseSource, res: RecolorResult): Promise<void> {
    const gen = this.gen;
    const round = this.round;
    const live = (): boolean => this.gen === gen && this.src === src && this.shows(src);
    // 61차: 처음 열 때 미룬 손질의 재질 목록 견본(해석 워커가 하던 견본 바꾸기)
    if (res.swatches && live()) {
      swapSwatches(sceneImages.get(src.scene), res.swatches);
      if (this.owed === src) this.owed = null;
    }
    const held = new Map(src.textures.map((h) => [h.id, h] as const));
    let textures = 0;
    // 코어가 받지 않으면 false(받은 그림은 코어가 닫는다)
    for (const t of res.textures) {
      if (!live()) {
        closeBitmap(t.bitmap);
        continue;
      }
      if (await this.v.setTexture(t.id, t.alpha === undefined ? t.bitmap : { bitmap: t.bitmap, alpha: t.alpha })) {
        textures++;
        settle(held.get(t.id));
      }
    }
    for (const id of res.plain ?? []) {
      const h = held.get(id);
      if (!h || !live()) continue;
      let data: Uint8Array;
      try {
        data = new Uint8Array(await h.blob.arrayBuffer());
      } catch {
        continue;
      }
      if (live() && (await this.v.setTexture(id, { data, alpha: false }))) {
        textures++;
        settle(h);
      }
    }
    // 261차: 주는 사이 새 차례(start — 또 잃었다 되찾음)가 시작됐으면 그 몫은 새 차례 손질이 끝낸다(전에는 여기서 새 몫을 줄여 「평균색」 경고가 남았다)
    if (round === this.round) this.partDone(src, textures);
  }

  /**
   * 쥐어 둔 바이트를 그대로 코어에 다시 준다(41차 — 코어는 처음 올릴 때와 같은 한도로 풀어 올린다). 한 번에 RAW_RESTORE_LANES장까지,
   * 읽지 못하거나 코어가 받지 않으면 그 무늬는 남는다(finish가 평균색 안내). 또 잃거나 거두면 멈춘다(되찾으면 남은 것을 다시 준다)
   */
  private giveRaw(src: ReleaseSource, list: readonly HeldTexture[]): void {
    const run = { cancelled: false };
    this.raw = run;
    const live = (): boolean => !run.cancelled && this.state !== 'lost' && this.src === src && this.shows(src);
    let next = 0;
    let given = 0;
    const lane = async (): Promise<void> => {
      while (next < list.length && live()) {
        const h = list[next++]!;
        let data: Uint8Array;
        try {
          data = new Uint8Array(await h.blob.arrayBuffer());
        } catch {
          continue;
        }
        if (live() && (await this.v.restoreTexture(h.id, data))) given++;
      }
    };
    void Promise.all(Array.from({ length: Math.min(RAW_RESTORE_LANES, list.length) }, lane)).then(() => {
      if (this.raw !== run) return;
      this.raw = null;
      if (this.state !== 'lost') this.partDone(src, given);
    });
  }

  /** 다시 주기 한 몫이 끝났다: 둘 다 끝나면 finish */
  private partDone(src: ReleaseSource, textures: number): void {
    if (src !== this.src) return;
    this.given += textures;
    if (--this.parts > 0) return;
    this.finish(src, this.given);
  }

  /**
   * 앱 몫이 끝났다: 남았으면 평균색으로 그린다고 알린다. 다 주었으면 코어가 아직 무늬를 다시 푸는 동안(restorePending) 끝 알림까지 안내를 두고,
   * 이미 끝났으면(마지막 무늬를 올리며 끝 알림이 먼저 왔으면) 여기서 거둔다
   */
  private finish(src: ReleaseSource | null, textures: number): void {
    if (src !== this.src || this.state === 'lost') return;
    const left = this.v.restoreNeed;
    this.last = { ms: Math.round(now() - this.t0), textures, left: left ? left.meshes.length + left.textures.length : 0 };
    // 61차: 처음 열 때 미룬 손질은 알림 없이 끝낸다(손질하지 못한 무늬는 평균색 — 해석 워커가 손질하지 못한 무늬를 빼던 것과 같은 모습)
    if (this.filling) {
      this.filling = false;
      return;
    }
    this.ui.refresh();
    if (left) {
      this.state = 'partial';
      this.ui.show('warn', RESTORE_FAIL_TITLE, RESTORE_FAIL_TEXT);
    } else if (!this.v.restorePending) this.done();
  }
}
