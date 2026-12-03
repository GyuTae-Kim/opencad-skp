// @vitest-environment jsdom
/**
 * 306차: 브라우저 기능이 없을 때 견딤 감사(NC 292차와 같은 주제).
 * 빌드 대상 es2022는 문법만 정한다 — 런타임 웹 API는 브라우저마다 다르다. 사용자 대상(휴대폰 보기·측정 — 2026-10-20)인
 * iOS Safari 15.4~17·Firefox ESR 115·데스크톱 Safari 16에 없는 API를 지운 채 실제 앱 입구(src/app/main.ts)를 불러와 그 기능 길을 부른다:
 *   - iOS Safari 15.4~16.3: CompressionStream·DecompressionStream·OffscreenCanvas, 워커 안 워커(해석 워커가 풀기 워커를 못 띄움),
 *     ~17.3·Safari 16: ArrayBuffer.prototype.transfer·Element.checkVisibility, iOS 15.4~15.x: CanvasRenderingContext2D.roundRect(그림 저장),
 *     iOS 전부: navigator.vibrate·요소 전체 화면, Safari·Firefox: navigator.userAgentData·deviceMemory, Firefox ESR 115: Intl.Segmenter·navigator.share,
 *     비보안 맥락(http LAN 주소): navigator.clipboard·crypto.subtle.
 * (가) 잡히지 않은 오류 0, 기능이 조용히 빠지지 않고 대체 길이 돈다(일의 수 — 저장 방식 예제·직접 풀기·평균색 경고·순수 SHA-256·rect 상자·글자 묶음 줄이기·execCommand 복사·3D 보기 초점),
 * (나) 첫 화면(시작 화면·예제 열기·파일 열기·측정 결과 복사)이 막히지 않는다, (다) 워커 안 API가 없으면 대체 길·알아듣는 경고 글,
 * (마) 고침은 없는 브라우저만(roundRect가 있으면 그대로 — 여기서는 없는 쪽만 본다).
 * 문법(리드 덧붙임 — NC 292차 꼴): es2022 빌드가 낮추지 않는 Safari 16.4 전 문법(정규식 뒤돌아보기·클래스 정적 블록)과 Safari 17 전 정규식 v 깃발·고치개가
 * src 전체(워커 진입점 넷)·서비스 워커 본문에 없는지 소스 글로 본다 — 있으면 그 모듈(워커면 워커 전체)이 SyntaxError로 읽히지 않는다.
 * 해석 워커는 같은 스레드(embed305 꼴). 어긴 것 목록 전체를 메시지로 내고, 파일 끝에 지운 전역·가짜·앱을 되돌린다(공용 규칙 18·19번).
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { tapeResult } from '../../src/app/measure';
import { skpFileToScene, type SkpModelRead } from '../../src/index';
import { bytesSource, sourceSha256 } from '../../src/range';
import { prepareSceneTextures } from '../../src/worker/textures';
import type { SkpDoc } from '../../src/app/doc';

const SAMPLE = sampleSkpBytes();
/** model.dat를 DEFLATE로 묶은 예제(실제 파일처럼 — CompressionStream 없이 node zlib로) */
const DEFLATED = sampleSkpBytes((d) => new Uint8Array(deflateRawSync(d)));

/** ZIP 지역 머리에서 이름이 name인 항목의 방식(0 저장·8 DEFLATE, 없으면 -1) */
function zipMethod(bytes: Uint8Array, name: string): number {
  const dec = new TextDecoder();
  for (let i = 0; i + 30 <= bytes.length; i++) {
    if (bytes[i] !== 0x50 || bytes[i + 1] !== 0x4b || bytes[i + 2] !== 0x03 || bytes[i + 3] !== 0x04) continue;
    const n = bytes[i + 26]! | (bytes[i + 27]! << 8);
    if (dec.decode(bytes.subarray(i + 30, i + 30 + n)) === name) return bytes[i + 8]! | (bytes[i + 9]! << 8);
  }
  return -1;
}

// ───────────────────────── 해석 워커를 같은 스레드에서(embed305 꼴) ─────────────────────────

let current: FakeParseWorker | null = null;
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
/** 해석 워커에 넘긴 파일(마지막) */
let sentFile: Blob | null = null;
/** 해석 워커 밖 워커를 만들려 한 수(워커 안 워커가 없는 브라우저 — 만들지 못함) */
let otherWorkers = 0;
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) {
      otherWorkers++;
      throw new TypeError('Worker is not a constructor');
    }
    current = this;
  }
  postMessage(data: unknown): void {
    if (this.dead) return;
    const file = (data as { file?: unknown } | null)?.file;
    if (file instanceof Blob) sentFile = file;
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  deliver(data: unknown): void {
    if (!this.dead) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
  }
}

// ───────────────────────── 기다리기(공용 규칙 13번) ─────────────────────────

/** 다시 그리기·번역층을 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초 */
async function settle(): Promise<void> {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 4 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}

/** 조건이 설 때까지(마감 5초). 서지 않으면 false */
async function until(ok: () => boolean): Promise<boolean> {
  try {
    await vi.waitFor(
      () => {
        if (!ok()) throw new Error('아직');
      },
      { timeout: 5_000, interval: 5 },
    );
    return true;
  } catch {
    return false;
  }
}

// ───────────────────────── 전역 지우기·되돌리기(공용 규칙 19번 — 파일 끝에 모두) ─────────────────────────

const undo: (() => void)[] = [];
/** 지우지 못한 전역(시험 틀 잘못 — 첫 it가 낸다) */
const stuck: string[] = [];

/**
 * owner에서 key를 없앤다: 원형 사슬에서 그 칸을 가진 곳을 찾아 지우고(없으면 이미 없음), 되돌림을 적는다.
 * shadow면 지우지 않고 owner 자신에 undefined 칸을 얹는다(원형을 다른 곳이 함께 쓰는 것 — crypto.subtle).
 */
function gone(owner: object, key: string, label: string, shadow = false): void {
  if (shadow) {
    const own = Object.getOwnPropertyDescriptor(owner, key);
    Object.defineProperty(owner, key, { configurable: true, writable: true, value: undefined });
    undo.push(() => {
      if (own) Object.defineProperty(owner, key, own);
      else Reflect.deleteProperty(owner, key);
    });
  } else {
    for (let o: object | null = owner; o; o = Object.getPrototypeOf(o) as object | null) {
      const d = Object.getOwnPropertyDescriptor(o, key);
      if (!d) continue;
      const at = o;
      Reflect.deleteProperty(at, key);
      undo.push(() => Object.defineProperty(at, key, d));
    }
  }
  if (typeof (owner as Record<string, unknown>)[key] !== 'undefined') stuck.push(label);
}

/** 전역 칸을 바꾸고 되돌림을 적는다(없던 칸은 지운다) */
function swap(target: object, key: string, desc: PropertyDescriptor): () => void {
  const before = Object.getOwnPropertyDescriptor(target, key);
  Object.defineProperty(target, key, { configurable: true, ...desc });
  const back = (): void => {
    if (before) Object.defineProperty(target, key, before);
    else Reflect.deleteProperty(target, key);
  };
  undo.push(back);
  return back;
}

const uncaught: string[] = [];

// ───────────────────────── 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  els: { busy: HTMLElement; notice: HTMLElement; start: HTMLElement };
  ensureViewer(): Promise<boolean>;
  closeNotice(): void;
  closeMenu(): void;
  openFile(file: File): Promise<boolean>;
  toggleMoreMenu(): void;
  onMeasure(m: unknown): void;
  copyMeasure(which: 'current'): void;
}
let app: Inner;

const notice = (): { shown: boolean; title: string; text: string } => {
  const n = app.els.notice;
  return { shown: !n.hidden, title: n.querySelector('.notice-text > b')?.textContent ?? '', text: n.querySelector('.notice-text > span')?.textContent ?? '' };
};
const idle = (): boolean => app.els.busy.hidden && !app.busy && app.parsingSeq === 0;
const menuLabels = (): string[] => [...document.querySelectorAll('.menu .menu-label')].map((el) => el.textContent ?? '');

/** 2D 문맥 흉내(부른 메서드를 적는다) — roundRect가 없다(iOS Safari 15.4~15.x — Safari 16 전) */
function oldContext2d(calls: string[]): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = { fillStyle: '#000000', strokeStyle: '#000000', font: '10px sans-serif', globalAlpha: 1 };
  const ret = { width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2, addColorStop() {} };
  return new Proxy(store, {
    get: (t, k) => {
      if (k === 'roundRect') return undefined;
      if (k in t) return t[k];
      return (...a: unknown[]) => {
        calls.push(`${String(k)}(${a.map((v) => (typeof v === 'number' ? String(v) : typeof v)).join(',')})`);
        return ret;
      };
    },
    set: (t, k, v) => {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

describe('306차: 브라우저 기능이 없을 때 — iOS Safari 15.4~17·Firefox ESR 115·Safari 16에 없는 API를 지운 채 실제 앱', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(공용 규칙 5번 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter'), import('../../src/app/sample')]) await m;
    const selfDesc = Object.getOwnPropertyDescriptor(globalThis, 'self');
    Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
    try {
      await import('../../src/worker/parse.worker');
    } finally {
      if (selfDesc) Object.defineProperty(globalThis, 'self', selfDesc);
      else Reflect.deleteProperty(globalThis, 'self');
    }
    expect(typeof scope.onmessage).toBe('function');
    vi.stubGlobal('Worker', FakeParseWorker);
    if (typeof Blob.prototype.arrayBuffer !== 'function') {
      Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
        return new Promise((ok, fail) => {
          const fr = new FileReader();
          fr.onload = () => ok(fr.result as ArrayBuffer);
          fr.onerror = () => fail(fr.error);
          fr.readAsArrayBuffer(this);
        });
      };
      undo.push(() => Reflect.deleteProperty(Blob.prototype, 'arrayBuffer'));
    }
    const u = URL as unknown as Record<string, unknown>;
    const urls = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = () => 'blob:r306';
    u.revokeObjectURL = () => {};
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
    // 대상 브라우저 모두에 있는 것(ResizeObserver·matchMedia — jsdom에 없음)은 세운다
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    const gls = new WeakMap<HTMLCanvasElement, unknown>();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      if (type === 'webgl2') {
        if (!gls.has(this)) gls.set(this, new FakeGL(this));
        return gls.get(this);
      }
      return type === '2d' ? fake2d() : null;
    } as typeof getContext;
    undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
    if (typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {};
      undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
    }
    const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
    const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
    const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
    const onWinRejection = (e: PromiseRejectionEvent): void => void uncaught.push(`창 약속 거부: ${String(e.reason)}`);
    process.on('unhandledRejection', onRejection);
    process.on('uncaughtException', onException);
    window.addEventListener('error', onWinError);
    window.addEventListener('unhandledrejection', onWinRejection);
    undo.push(() => {
      process.off('unhandledRejection', onRejection);
      process.off('uncaughtException', onException);
      window.removeEventListener('error', onWinError);
      window.removeEventListener('unhandledrejection', onWinRejection);
    });
    // 없는 브라우저: 앱을 세우기 전에 지운다(첫 화면부터 그 브라우저처럼)
    gone(globalThis, 'CompressionStream', 'CompressionStream(iOS 15.4~16.3)');
    gone(globalThis, 'DecompressionStream', 'DecompressionStream(iOS 15.4~16.3)');
    gone(globalThis, 'OffscreenCanvas', 'OffscreenCanvas(iOS 15.4~16.3)');
    gone(ArrayBuffer.prototype, 'transfer', 'ArrayBuffer.prototype.transfer(iOS ~17.3·Safari 16·Firefox 115)');
    gone(Element.prototype, 'checkVisibility', 'Element.checkVisibility(iOS ~17.3·Safari 16)');
    gone(Element.prototype, 'requestFullscreen', 'Element.requestFullscreen(iPhone Safari)');
    gone(document, 'fullscreenEnabled', 'document.fullscreenEnabled(iPhone Safari)');
    for (const k of ['vibrate', 'share', 'canShare', 'userAgentData', 'deviceMemory', 'clipboard']) gone(navigator, k, `navigator.${k}`);
    gone(globalThis.crypto, 'subtle', 'crypto.subtle(비보안 맥락)', true);
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    await import('../../src/app/main');
    const handle = (globalThis as { opencadApp?: { app: unknown } }).opencadApp;
    expect(handle, 'main.ts가 앱을 세우지 않음').toBeTruthy();
    app = handle!.app as Inner;
    expect(await app.ensureViewer()).toBe(true);
    expect(await until(() => !!app.measureTool), '측정 도구를 만드는 중').toBe(true);
    await settle();
  });
  afterAll(() => {
    app?.measureTool?.dispose();
    app?.viewer?.dispose();
    Reflect.deleteProperty(globalThis, 'opencadApp');
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('(나)(가) 첫 화면: 없는 API로 시작 화면이 서고, 예제는 저장 방식으로 만들어 열고(CompressionStream 없음), DEFLATE 파일은 해석기가 직접 푼다(DecompressionStream 없음)', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    if (stuck.length) bad.push(`시험 틀: 지우지 못한 전역 ${stuck.join(' · ')}`);
    if (uncaught.length) bad.push(`(나) 앱을 세우는 동안 잡히지 않은 오류: ${uncaught.join(' | ')}`);
    const sample = [...app.els.start.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === '예제 열기');
    if (app.els.start.hidden || !sample) bad.push(`(나) 시작 화면 ${app.els.start.hidden ? '숨음' : ''}·「예제 열기」 ${sample ? '있음' : '없음'}`);
    if (!document.querySelector('input[type="file"]')) bad.push('(나) 파일 열기 칸이 없음');
    // 예제 열기: CompressionStream이 없으면 저장 방식(0) 예제 — 같은 장면이 열린다
    sentFile = null;
    sample?.click();
    if (!(await until(() => app.doc?.name === SAMPLE_NAME && idle()))) bad.push(`(나) 예제가 열리지 않음: 문서 ${app.doc?.name}·덮개 ${idle()}`);
    await settle();
    if (notice().shown) bad.push(`(가) 예제 열기 알림 ${JSON.stringify(notice())}`);
    const sent = sentFile ? new Uint8Array(await (sentFile as Blob).arrayBuffer()) : null;
    if (!sent || zipMethod(sent, 'model.dat') !== 0) bad.push(`(가) 예제의 model.dat 방식 ${sent ? zipMethod(sent, 'model.dat') : '파일 없음'} — 저장(0)이어야(CompressionStream 대체 길)`);
    // DEFLATE로 묶은 파일: 내장 풀기가 없으면 해석기가 직접 푼다(앱 열기)
    if (zipMethod(DEFLATED, 'model.dat') !== 8) bad.push('시험 틀: DEFLATE 예제가 아님');
    await app.openFile(new File([DEFLATED as BlobPart], 'deflate.skp'));
    await settle();
    if (app.doc?.name !== 'deflate.skp' || notice().shown) bad.push(`(가) DEFLATE 파일 열기: 문서 ${app.doc?.name}·알림 ${JSON.stringify(notice())}`);
    // 같은 파일을 흐름 문턱 0으로(큰 모형 길): 내장 풀기가 없으면 통째로 읽기('whole') — 대체 길 한 번
    const reads: SkpModelRead[] = [];
    const res = await skpFileToScene(new Blob([DEFLATED as BlobPart]), { name: 'deflate.skp', streamMin: 0, onModelRead: (how) => reads.push(how) });
    if (JSON.stringify(reads) !== JSON.stringify(['whole']) || !res.scene.meshes.length) bad.push(`(다) 흐름 문턱 0 읽기 ${JSON.stringify(reads)}·그물 ${res.scene.meshes.length} — ['whole']이어야(DecompressionStream 대체 길)`);
    if (otherWorkers) bad.push(`(다) 풀기 워커를 ${otherWorkers}번 만들려 함(내장 풀기가 없으면 띄우지 않음)`);
    bad.push(...uncaught.slice(errs).map((e) => `(가) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(다) 워커 안 API: OffscreenCanvas가 없으면 색 바꾼 무늬는 평균색 + 경고 글, 알파 무늬는 그대로 / crypto.subtle이 없으면 순수 SHA-256이 같은 값', async () => {
    const bad: string[] = [];
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const scene = {
      name: 't',
      units: 'mm',
      lines: [],
      meshes: [{ id: 'm1', positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]), texture: 'c1', uvs: new Float32Array(6) }],
      textures: [
        { id: 'c1', data: png, mime: 'image/png', width: 1, height: 1 },
        { id: 'a1', data: png, mime: 'image/png', width: 1, height: 1 },
      ],
      meta: {
        textures: [
          { id: 'c1', material: 'c1', folder: 'c1', path: 'c1.png', tile: [1, 1], alphaPossible: false, colorize: { type: 'shift', color: [1, 2, 3] } },
          { id: 'a1', material: 'a1', folder: 'a1', path: 'a1.png', tile: [1, 1], alphaPossible: true },
        ],
      },
    } as unknown as Scene3d;
    const res = await prepareSceneTextures(scene, 1024);
    const got = { decoded: res.decoded, dropped: res.dropped, alpha: res.alpha, left: (scene.textures ?? []).map((t) => t.id), mesh: scene.meshes[0]?.texture ?? null };
    if (JSON.stringify(got) !== JSON.stringify({ decoded: 0, dropped: 1, alpha: 0, left: ['a1'], mesh: null })) bad.push(`(다) 무늬 손질 ${JSON.stringify(got)}`);
    if (!(scene.warnings ?? []).includes('무늬 그림 1개는 풀거나 색을 바꾸지 못해 평균색으로 그렸습니다')) bad.push(`(다) 평균색 경고 글 없음: ${JSON.stringify(scene.warnings)}`);
    // 지문(파일별 안내 열쇠): 내장이 없으면 덩이씩 순수 SHA-256 — 같은 값
    if (globalThis.crypto?.subtle) bad.push('시험 틀: crypto.subtle이 남음');
    const hex = Buffer.from(await sourceSha256(bytesSource(SAMPLE))).toString('hex');
    const want = createHash('sha256').update(SAMPLE).digest('hex');
    if (hex !== want) bad.push(`(다) 순수 SHA-256 ${hex} ≠ ${want}`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(가) 그림 저장: roundRect가 없으면 측정 글 상자를 rect로(바탕·테두리가 빠지지 않음), Intl.Segmenter가 없어도 이름을 255바이트로, 공유 단추 없음, 숨은 연 곳 다음은 3D 보기 초점', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const long = '가'.repeat(100);
    await app.openFile(new File([SAMPLE as BlobPart], `${long}.skp`));
    await settle();
    if (app.doc?.name !== `${long}.skp`) bad.push(`긴 이름 파일이 열리지 않음: ${app.doc?.name}`);
    // 측정 결과 글 상자(3D 보기 칸 안 — 덧그림 층 옆)
    const host = document.querySelector('.overlay')?.parentElement;
    const label = document.createElement('div');
    label.className = 'measure-label';
    label.textContent = '1,000 mm';
    Object.defineProperty(label, 'getBoundingClientRect', { value: () => ({ left: 20, top: 30, width: 80, height: 22, right: 100, bottom: 52, x: 20, y: 30, toJSON: () => ({}) }) });
    host?.append(label);
    if (!host) bad.push('시험 틀: 덧그림 층의 칸이 없음');
    const v = app.viewer!;
    v.toBlob = async () => new Blob([new Uint8Array(8)], { type: 'image/png' });
    const calls: string[] = [];
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === '2d' ? oldContext2d(calls) : (getContext as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof getContext;
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) {
      setTimeout(() => cb(new Blob([new Uint8Array(8)], { type: 'image/png' })), 0);
    } as typeof toBlob;
    const click = HTMLAnchorElement.prototype.click;
    const downloads: string[] = [];
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    };
    const backBitmap = swap(globalThis, 'createImageBitmap', { writable: true, value: async () => ({ width: 4, height: 3, close() {} }) });
    const intl = Object.getOwnPropertyDescriptor(Intl, 'Segmenter');
    Reflect.deleteProperty(Intl, 'Segmenter');
    const timers = vi.spyOn(globalThis, 'setTimeout');
    try {
      if (typeof (Intl as { Segmenter?: unknown }).Segmenter !== 'undefined') bad.push('시험 틀: Intl.Segmenter가 남음');
      // 넓은 화면 전용 「그림 저장」 버튼으로 연다 — 좁은 화면으로 바뀌어 CSS로 숨었다고 본다(초점이 들지 않음)
      const opener = document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]');
      if (!opener) bad.push('도구 막대 「그림 저장」 버튼 없음');
      opener?.focus();
      let openerFocus = 0;
      if (opener) Object.defineProperty(opener, 'focus', { configurable: true, value: () => void openerFocus++ });
      opener?.click();
      await until(() => !!document.querySelector('.export-dialog'));
      await settle();
      const acts = [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')].map((b) => (b.textContent ?? '').trim());
      if (acts.includes('공유') || !acts.includes('PNG 저장')) bad.push(`(가) navigator.share 없음 — 그림 저장 단추 ${acts.join(' · ')}(공유가 없어야)`);
      const png = [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')].find((b) => (b.textContent ?? '').trim() === 'PNG 저장');
      png?.focus();
      png?.click();
      if (!(await until(() => downloads.length > 0 && !document.querySelector('.export-dialog')))) bad.push(`(가) PNG 저장이 끝나지 않음: 내려받기 ${downloads.length}·알림 ${JSON.stringify(notice())}`);
      await settle();
      // 측정 글 상자: beginPath 뒤 모서리 없는 상자(rect) → fill → stroke
      const at = calls.indexOf('rect(20.5,30.5,79,21)');
      if (at < 0 || calls[at + 1] !== 'fill()' || calls[at + 2] !== 'stroke()')
        bad.push(`(가) roundRect가 없는 브라우저: 측정 글 상자의 바탕·테두리가 그림에서 빠짐(rect ${calls.filter((c) => c.startsWith('rect(')).length}번 — 상자 앞뒤 ${JSON.stringify(calls.filter((c) => /^(beginPath|rect|fill|stroke)\(/.test(c)).slice(0, 8))})`);
      if (!calls.some((c) => c.startsWith('fillText('))) bad.push('시험 틀: 측정 글을 그리지 않음');
      // 내보낼 이름: Intl.Segmenter 없이도 글자 묶음 경계에서 255바이트 안(확장자 .png 그대로)
      const name = downloads[0] ?? '';
      const want = `${'가'.repeat(83)}.png`;
      if (name !== want) bad.push(`(가) Intl.Segmenter 없음 — 내보낼 이름 ${Buffer.byteLength(name)}바이트 「${name.slice(0, 6)}…${name.slice(-6)}」 — ${Buffer.byteLength(want)}바이트 「가×83.png」이어야`);
      // 닫은 뒤 초점: checkVisibility가 없어 숨은 연 곳에 먼저 주어 보고(들지 않음) 3D 보기로(296차와 같은 끝)
      if (openerFocus !== 1 || document.activeElement !== v.canvas) bad.push(`(가) checkVisibility 없음 — 닫은 뒤 초점 ${document.activeElement?.localName}(연 곳 시도 ${openerFocus}) — 3D 보기여야`);
    } finally {
      for (const [i, c] of timers.mock.calls.entries())
        if (c[1] === 4000) {
          (c[0] as unknown as () => void)();
          clearTimeout(timers.mock.results[i]!.value as ReturnType<typeof setTimeout>);
        }
      timers.mockRestore();
      if (intl) Object.defineProperty(Intl, 'Segmenter', intl);
      backBitmap();
      HTMLAnchorElement.prototype.click = click;
      HTMLCanvasElement.prototype.toBlob = toBlob;
      HTMLCanvasElement.prototype.getContext = getContext;
      delete v.toBlob;
      label.remove();
      app.closeNotice();
    }
    bad.push(...uncaught.slice(errs).map((e) => `(가) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(가)(나) 측정 결과 복사: 클립보드 API가 없으면 숨긴 글 칸 execCommand로 한 번 — 「복사했습니다」, 보기 설정 메뉴에 전체 화면 없음', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const doc = document as unknown as Record<string, unknown>;
    let execs = 0;
    doc.execCommand = (cmd: string): boolean => {
      if (cmd === 'copy') execs++;
      return true;
    };
    try {
      app.onMeasure(tapeResult([0, 0, 0], [1000, 0, 0]));
      app.copyMeasure('current');
      if (!(await until(() => notice().shown))) bad.push('(가) 복사 뒤 알림이 없음(조용함)');
      if (execs !== 1 || notice().title !== '복사했습니다') bad.push(`(가) navigator.clipboard 없음 — execCommand ${execs}번·알림 ${JSON.stringify(notice())}`);
      if (document.querySelector('textarea[readonly]')) bad.push('(가) 복사용 숨긴 글 칸이 남음');
    } finally {
      Reflect.deleteProperty(doc, 'execCommand');
      app.onMeasure(null);
      app.closeNotice();
    }
    app.toggleMoreMenu();
    const more = menuLabels();
    if (!more.length || more.includes('전체 화면')) bad.push(`(가) 전체 화면이 없는 브라우저의 보기 설정 메뉴: ${more.join(' · ')}`);
    app.closeMenu();
    bad.push(...uncaught.slice(errs).map((e) => `(가) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── 문법(리드 덧붙임 — 빌드가 낮추지 않는 것) ─────────────────────────

const ROOT = resolve(__dirname, '../..');
/** 주석 줄(코드가 아님) */
const isComment = (t: string): boolean => t.startsWith('*') || t.startsWith('/*') || t.startsWith('//');
/**
 * es2022 빌드(vite build.target)가 그대로 두는데 대상 브라우저가 모르는 문법 — 모듈을 읽을 때(또는 그 정규식을 만들 때) SyntaxError:
 * 정규식 뒤돌아보기(ES2018이지만 Safari 16.4 전 없음), 클래스 정적 블록(ES2022 — Safari 16.4 전 없음),
 * 정규식 v 깃발(ES2024 — Safari 17 전 없음)·고치개 `(?i:`(ES2025 — Safari 없음)
 */
const SYNTAX: [string, RegExp][] = [
  ['정규식 뒤돌아보기 (?<= (?<!', /\(\?<[=!]/],
  ['클래스 정적 블록 static {', /^\s*static\s*\{/],
  ['정규식 고치개 (?i: (?-i:', /\(\?(?:[ims]+(?:-[ims]*)?|-[ims]+):/],
  ['정규식 v 깃발', /\S\/[dgimsuy]*v[dgimsuy]*[),;.]|new RegExp\([^)]*,\s*['"`][dgimsuy]*v/],
];

describe('306차: 문법 — Safari 15.4가 모르는 문법이 src·서비스 워커에 없다', () => {
  it('src 전체(.ts — 워커 진입점 넷)와 tools/sw-template.js에 정규식 뒤돌아보기·클래스 정적 블록·v 깃발·고치개가 없다', () => {
    const src = resolve(ROOT, 'src');
    const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => `src/${f.split(sep).join('/')}`);
    const workers = files.filter((f) => f.endsWith('.worker.ts')).sort();
    expect(workers, '워커 진입점').toEqual(['src/worker/inflate.worker.ts', 'src/worker/parse.worker.ts', 'src/worker/print.worker.ts', 'src/worker/recolor.worker.ts']);
    const bad: string[] = [];
    for (const f of [...files, 'tools/sw-template.js'])
      readFileSync(resolve(ROOT, f), 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (isComment(line.trim())) return;
          for (const [what, re] of SYNTAX) if (re.test(line)) bad.push(`${f}:${i + 1} ${what}: ${line.trim().slice(0, 120)}`);
        });
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
