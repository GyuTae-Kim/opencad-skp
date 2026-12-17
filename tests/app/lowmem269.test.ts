// @vitest-environment jsdom
/**
 * 269차: 메모리 부족 알림 견딤 감사(사용자 정책 2026-11-02 — 처리는 로컬이니 파일 크기로 거절하거나 자르지 말고, 기기가 못 잡으면 메모리 부족으로 안내).
 * 큰 SKP를 열다 기기 메모리가 모자라면 브라우저가 RangeError(「Array buffer allocation failed」 등)·글 없는 워커 error 사건·「out of memory」 DataCloneError·
 * Blob·createObjectURL 실패를 낸다. 이때 (가) 앱이 멈추거나 「여는 중」에 남지 않고, 「메모리가 모자랍니다」 뜻의 이미 있는 글
 * (해석 워커가 멈췄습니다(메모리가 모자랄 수 있습니다) — client.ts)로 알리며 영어 원문을 그대로 보이지 않고, (나) 앞에 열려 있던 문서가 그대로이며
 * 다시 열기·다른 파일 열기가 되고(죽은 워커는 버리고 새로), (다) 단계마다 알림이 맞고(파일을 「읽지 못했습니다」·파일 손상·「객체가 너무 깊게 겹쳤습니다」와
 * 메모리를 섞지 않는다), (라) 모르는 꼴·읽지 못해 건너뛴 그림은 조용히 빠지지 않는다(장면 경고 — 상태 막대 경고 수. 522차부터 까닭별 글).
 * 해석기는 던지는 가짜(글 풀기 TextDecoder.decode·파일 읽기 SkpSource.read를 정한 차례에 한 번 던지게)로 본다. 앱은 실제 앱(SkpViewerApp + 번역층 +
 * 실제 코어 뷰어 — 가짜 WebGL2)에서 가짜 Worker가 실제 해석 워커 모듈과 메시지를 주고받게 하고(workerfail256 꼴) Blob.arrayBuffer·워커의 결과 보내기·
 * createObjectURL·코어 setScene을 한 번 던지게 한다. 실제로 큰 메모리를 잡지 않는다.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { ID13, mfcFile, move13, squareEntities } from '../mfcwrite';
import { sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import { sceneHasGeometry } from '../../src/app/protocol';
import { skpFileToScene, skpToScene, skpToSceneAsync, type SkpFileResult } from '../../src/index';
import { bytesSource, type SkpSource } from '../../src/range';
import { isOutOfMemory } from '../../src/oom';
import { nodeDeflate } from '../build';
import type { SkpDoc } from '../../src/app/doc';

/** 메모리가 모자랄 때 브라우저(V8)가 내는 오류 꼴 */
const oom = (): RangeError => new RangeError('Array buffer allocation failed');
/** 결과를 옮기다 메모리가 모자랄 때(V8 — 이름 DataCloneError) */
const cloneOom = (): Error => Object.assign(new Error('Data cannot be cloned, out of memory.'), { name: 'DataCloneError' });
/** 이미 있는 메모리 글(client.ts — 해석 워커가 응답 없이 죽었을 때) */
const MEMORY = '해석 워커가 멈췄습니다(메모리가 모자랄 수 있습니다)';
/** 건너뛴 그림의 경고(images.ts — 522차부터 까닭별: 모르는 꼴·읽지 못함(잘림·깨짐·메모리)·선택 한도 — 앱은 한도를 주지 않는다) */
const SKIPPED = /^그림 \d+개는 .+ 건너뛰었습니다/;
const UNKNOWN = /^그림 \d+개는 모르는 꼴이라 건너뛰었습니다$/;
const UNREAD = /^그림 \d+개는 읽지 못해 건너뛰었습니다\(파일이 잘렸거나 깨졌거나 메모리가 모자랄 수 있습니다\)$/;

/** 「예제 열기」가 쓰는 예제 SKP(2021+ 꾸러미 — 저장 방식, 무늬·그림 든 것, 메모리에서) */
const STORED = sampleSkpBytes();
/** 2020 이하 꼴(정의 이름이 넓은 글이라 글 풀기를 부른다) */
const OLD = mfcFile({
  schemas: 'v18',
  definitions: [
    { name: '바깥', entities: { instances: [{ def: 1, xform: move13(0, 0, 10) }] } },
    { name: '안', entities: squareEntities() },
  ],
  root: { instances: [{ def: 0, xform: ID13 }] },
});

/** 장면의 견줄 꼴(형상 수·무늬 수·경고) */
const shape = (s: Scene3d): string => JSON.stringify({ meshes: s.meshes.length, lines: s.lines.length, textures: s.textures?.length ?? 0, warnings: s.warnings ?? [] });

// ───────────────────────── 해석기 ─────────────────────────

/** TextDecoder.decode를 failAt번째 부름에 err로 한 번 던지게 하고(0이면 세기만) run을 돌린다. 부른 자리(src 파일)를 차례대로 적는다 */
async function withDecode<T>(failAt: number, err: unknown, run: () => T | Promise<T>): Promise<{ out?: T; thrown?: unknown; sites: string[] }> {
  const proto = TextDecoder.prototype;
  const base = proto.decode;
  const sites: string[] = [];
  proto.decode = function (this: TextDecoder, ...args: Parameters<TextDecoder['decode']>): string {
    sites.push(/\/src\/([\w./-]+?\.ts)/.exec(new Error().stack ?? '')?.[1] ?? '?');
    if (sites.length === failAt) throw err;
    return base.apply(this, args);
  };
  try {
    return { out: await run(), sites };
  } catch (e) {
    return { thrown: e, sites };
  } finally {
    proto.decode = base;
  }
}

describe('269차 해석기: 메모리가 모자라 난 오류는 파일이 깨진 것(「읽지 못했습니다」·손상·너무 깊은 겹)으로 감싸지 않고 던진다 — 앱 해석 워커가 메모리 글로 답한다', () => {
  it('2021+ 꾸러미: 파일 읽기(SkpSource.read)가 몇 번째에서 던져도 같은 오류로 던지거나 보통과 같은 장면 — 그림 항목만은 건너뛰고 그 경고를 남겨도 된다', async () => {
    let reads = 0;
    const source = (failAt: number, err: unknown): SkpSource => {
      const base = bytesSource(STORED);
      let n = 0;
      return {
        size: base.size,
        read: async (a, b) => {
          reads = ++n;
          if (n === failAt) throw err;
          return base.read(a, b);
        },
      };
    };
    const normal = await skpFileToScene(source(0, null));
    const total = reads;
    expect(total).toBeGreaterThan(0);
    const want = shape(normal.scene);
    const bad: string[] = [];
    for (let k = 1; k <= total; k++) {
      const err = oom();
      let r: SkpFileResult;
      try {
        r = await skpFileToScene(source(k, err));
      } catch (e) {
        if (e !== err) bad.push(`${k} 다른 오류: ${String(e)}`);
        continue;
      }
      if (shape(r.scene) === want) continue;
      // 그림 항목을 읽다 던지면 그 그림만 건너뛴다(경고를 남김 — 장면 경고·형상은 보통과 같고 무늬만 빠질 수 있다)
      const skipped =
        !!r.images &&
        r.images.skipped > (normal.images?.skipped ?? 0) &&
        r.images.warnings.some((w) => UNREAD.test(w)) &&
        JSON.stringify(r.scene.warnings ?? []) === JSON.stringify(normal.scene.warnings ?? []) &&
        sceneHasGeometry(r.scene);
      if (!skipped) bad.push(`${k} ${JSON.stringify(r.scene.warnings ?? []).slice(0, 200)} · 그림 ${r.images ? r.images.skipped : '없음'}`);
    }
    expect(bad, `읽기 ${total}번`).toEqual([]);
  });

  it('2020 이하: 글 풀기가 던지면 「객체가 너무 깊게 겹쳤습니다」·파일 손상으로 감싸지 않고 같은 오류로 던진다 — 호출 스택 넘침만 예전처럼 그 글', async () => {
    const read = (): Scene3d => skpToScene(OLD.slice());
    const normal = await withDecode(0, null, read);
    expect(normal.thrown).toBeUndefined();
    expect(sceneHasGeometry(normal.out!)).toBe(true);
    const n = normal.sites.length;
    expect(n).toBeGreaterThan(0);
    const want = shape(normal.out!);
    const bad: string[] = [];
    for (let k = 1; k <= n; k++) {
      const err = oom();
      const r = await withDecode(k, err, read);
      if (r.thrown === err) continue;
      if (r.thrown !== undefined) bad.push(`${k} 다른 오류: ${String(r.thrown)}`);
      else if (shape(r.out!) !== want) bad.push(`${k} ${JSON.stringify(r.out!.warnings ?? []).slice(0, 200)}`);
    }
    expect(bad).toEqual([]);
    // 대조: 호출 스택 넘침(RangeError — 자기를 품는 깊은 파일)은 예전처럼 「객체가 너무 깊게 겹쳤습니다」(던지지 않고 경고)
    const deep = await withDecode(n, new RangeError('Maximum call stack size exceeded'), read);
    expect(deep.thrown).toBeUndefined();
    expect(deep.out!.warnings?.some((w) => w.includes('객체가 너무 깊게 겹쳤습니다'))).toBe(true);
  });

  it('2021+ 꾸러미: 재질 목록·model.dat 풀기·읽기·풀면서 읽기·장면 만들기 안에서 메모리가 모자라면 「읽지 못했습니다」·「만들지 못했습니다」·앞부분만 읽음(손상)으로 감싸지 않고 같은 오류로 던진다', async () => {
    // 그 단계의 catch 안에서 한 번 던지게 한다: 그 단계에서만 읽는 선택 칸(게터)·미리 푼 model.dat의 길이·풀면서 읽기의 풀기 펌프
    const throwing = <T extends object>(key: string, err: unknown): T =>
      Object.defineProperty({}, key, {
        get: () => {
          throw err;
        },
      }) as T;
    expect(typeof DecompressionStream, '풀면서 읽기 길(내장 풀기)').toBe('function');
    const deflated = sampleSkpBytes(nodeDeflate);
    const cases: [string, (err: unknown) => Scene3d | Promise<Scene3d>][] = [
      ['재질·스타일 목록', (err) => skpToScene(STORED.slice(), throwing('textures', err))],
      ['model.dat 통째 풀기', (err) => skpToScene(STORED.slice(), { inflated: { get: () => throwing('length', err), delete: () => true } as unknown as Map<string, Uint8Array> })],
      ['model.dat 읽기', (err) => skpToScene(STORED.slice(), throwing('inflated', err))],
      ['풀면서 읽기', (err) => skpToSceneAsync(deflated.slice(), { streamMin: 0, inflate: () => Promise.reject(err) })],
      ['장면 만들기', (err) => skpToScene(STORED.slice(), throwing('maxUvVertices', err))],
    ];
    const bad: string[] = [];
    for (const [what, run] of cases) {
      const err = oom();
      try {
        const s = await run(err);
        bad.push(`${what}: 던지지 않음 ${JSON.stringify(s.warnings ?? []).slice(0, 200)}`);
      } catch (e) {
        if (e !== err) bad.push(`${what}: 다른 오류 ${String(e)}`);
      }
    }
    expect(bad).toEqual([]);
    // 대조: 메모리 꼴이 아닌 오류(깨진 파일 꼴)는 예전처럼 그 단계 글로(던지지 않고 빈 장면)
    const broken = skpToScene(STORED.slice(), throwing('maxUvVertices', new Error('깨짐')));
    expect(broken.warnings?.at(-1)).toBe('장면을 만들지 못했습니다: 깨짐');
  });

  it('망가진 파일의 음수 길이(「Invalid typed array length: -1」)는 메모리가 아니다 — 해석기는 예전처럼 앞부분 살리기(손상)·「읽지 못했습니다」로 끝내고 던지지 않는다', () => {
    const cases: [unknown, boolean][] = [
      [oom(), true],
      [new RangeError('Invalid typed array length: 4294967296'), true],
      [new RangeError('Invalid array length'), true],
      [cloneOom(), true],
      [new RangeError('Invalid typed array length: -1'), false],
      [new RangeError('Invalid array length: -5'), false],
      [new RangeError('Maximum call stack size exceeded'), false],
      [new RangeError('모서리 번호가 표 밖입니다'), false],
    ];
    expect(cases.map(([e]) => isOutOfMemory(e))).toEqual(cases.map(([, want]) => want));
    const junk = (): RangeError => new RangeError('Invalid typed array length: -1');
    const throwing = <T extends object>(key: string, err: unknown): T =>
      Object.defineProperty({}, key, {
        get: () => {
          throw err;
        },
      }) as T;
    // model.dat 통째 풀기가 던지면: 앞부분 살리기(손상 표시와 경고 — 「일부만 보입니다」 알림)
    const part = skpToScene(STORED.slice(), { inflated: { get: () => throwing('length', junk()), delete: () => true } as unknown as Map<string, Uint8Array> });
    expect([part.meta?.damaged, part.warnings?.some((w) => w.startsWith('model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(Invalid typed array length: -1)'))]).toEqual([true, true]);
    expect(sceneHasGeometry(part)).toBe(true);
    // model.dat 읽기가 던지면: 「읽지 못했습니다」 빈 장면(워커는 「열지 못했습니다」와 그 글 — 메모리 글이 아님)
    const read = skpToScene(STORED.slice(), throwing('inflated', junk()));
    expect(read.warnings?.at(-1)).toBe('SketchUp 파일을 읽지 못했습니다: Invalid typed array length: -1');
  });
});

// ───────────────────────── 실제 앱 ─────────────────────────

/** 워커 쪽 self 흉내(워커 모듈이 맨 위에서 const ctx = self로 쥔다) */
interface WorkerScope {
  onmessage: ((ev: MessageEvent) => unknown) | null;
  onmessageerror: ((ev: MessageEvent) => unknown) | null;
  postMessage(data: unknown, transfer?: Transferable[]): void;
  addEventListener(type: string, fn: (ev: MessageEvent) => void): void;
}
/** 지금 해석 워커 흉내(끝내면 null) — 워커 모듈의 postMessage가 여기로 간다 */
let current: FakeParseWorker | null = null;
/** 만든 해석 워커 수 */
let made = 0;
/** 다음 열기 요청에 해석 워커가 응답 없이 죽는다(글 없는 error 사건 — 메모리 부족 꼴) */
let crashNext = false;
/** 워커가 화면으로 보낼 때 먼저 부른다(결과 옮기기 실패 흉내 — 던지면 워커의 postMessage가 던진다) */
let sendHook: ((data: unknown) => void) | null = null;
const scope: WorkerScope = {
  onmessage: null,
  onmessageerror: null,
  postMessage: (data) => {
    sendHook?.(data);
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
  addEventListener: () => undefined,
};

/** 해석 워커 흉내(같은 스레드 — 실제 해석 워커 모듈과 메시지를 주고받는다). 풀기·지문 워커는 만들지 못한다(해석기가 같은 스레드에서 푼다) */
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  onmessageerror: ((ev: MessageEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    made++;
    current = this;
  }
  postMessage(data: unknown): void {
    if (this.dead) return;
    setTimeout(() => {
      if (this.dead) return;
      if ((data as { type?: string } | null)?.type === 'open' && crashNext) {
        crashNext = false;
        this.onerror?.({ message: '', preventDefault: () => undefined } as unknown as ErrorEvent);
        return;
      }
      void scope.onmessage?.({ data } as MessageEvent);
    }, 0);
  }
  deliver(data: unknown): void {
    if (!this.dead) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
  }
}

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  docPrint: Promise<ArrayBuffer | null> | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void; setScene(...a: unknown[]): void } | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  els: { busy: HTMLElement; start: HTMLElement; notice: HTMLElement; stWarn: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  cancelOpen(): void;
  closeNotice(): void;
}

/** 다음 Blob.arrayBuffer 부름 몇 번을 메모리 부족으로 거부한다 */
let failReads = 0;
/** 다음 URL.createObjectURL 부름 몇 번을 메모리 부족으로 던진다 */
let failUrls = 0;
const undo: (() => void)[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let dispose: (() => void) | undefined;
let inner: Inner | null = null;

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(listeners254 꼴 — 공용 규칙 13번) */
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

/** 파일을 고른 것처럼 열고 끝날 때까지(마감 3초 — 지나면 (가) 실패) 기다린다. 끝나지 않으면 다음 경우를 위해 취소한다. 앞 문서의 지문 읽기도 기다려 둔다(뒤 경우의 가짜 읽기 실패를 먹지 않게) */
async function openCase(a: Inner, file: string, bytes: Uint8Array = STORED): Promise<string> {
  let state = 'pending';
  void a.openFile(new File([bytes as BlobPart], file)).then(
    () => void (state = 'ok'),
    () => void (state = 'rejected'),
  );
  try {
    await vi.waitFor(
      () => {
        if (state === 'pending') throw new Error('아직 여는 중');
      },
      { timeout: 3000, interval: 5 },
    );
  } catch {
    /* 아래 단언이 잡는다 */
  }
  const ended = state;
  if (ended === 'pending') a.cancelOpen();
  await a.docPrint;
  await settle();
  return ended;
}

const noticeText = (a: Inner): string => (a.els.notice.hidden ? '' : (a.els.notice.textContent ?? '').replace(/\s+/g, ' ').trim());

/** 열지 못한 경우: (가) 풀림·여는 중 덮개·해석 표시가 남지 않음, 오류 알림 상자에 파일 이름, (나) 앞 문서 그대로, 잡히지 않은 예외 없음 */
function expectFailed(a: Inner, ended: string, file: string, prev: SkpDoc | null, errs: number): string {
  expect(ended, `${file} (가) 3초 안에 openFile이 풀림`).toBe('ok');
  const n = a.els.notice;
  expect([n.hidden, n.getAttribute('role'), n.className.replace('notice', '').trim()], `${file} 오류 알림 상자`).toEqual([false, 'alert', 'error']);
  const text = noticeText(a);
  expect(text, `${file} 알림 글`).toContain(`"${file}" 파일을 열지 못했습니다`);
  expect(a.doc, `${file} (나) 앞 문서 그대로`).toBe(prev);
  expect([a.els.busy.hidden, a.busy, a.parsingSeq], `${file} (가) 여는 중 덮개·해석 표시가 남지 않음`).toEqual([true, false, 0]);
  expect(uncaught.slice(errs), `${file} 잡히지 않은 예외·약속 거부`).toEqual([]);
  return text;
}

describe('269차 실제 앱: 큰 파일을 열다 메모리가 모자라면 멈추지 않고 메모리 글로 알리며, 앞 문서는 그대로이고 다시 열린다', () => {
  beforeAll(async () => {
    // 해석 워커 모듈(self 흉내로 불러 처리기를 단다)
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'self');
    Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
    try {
      await import('../../src/worker/parse.worker');
    } finally {
      if (desc) Object.defineProperty(globalThis, 'self', desc);
      else Reflect.deleteProperty(globalThis, 'self');
    }
    expect(typeof scope.onmessage).toBe('function');
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·속성 보기·놓기)을 미리 받아 둔다(공용 규칙 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/attrview'), import('../../src/app/release')]) await m;
    vi.stubGlobal('Worker', FakeParseWorker);
    // Blob.arrayBuffer(jsdom에 없으면 FileReader로 — 해석기·지문이 blob.slice().arrayBuffer()로 읽는다): failReads번은 메모리 부족으로 거부
    const abDesc = Object.getOwnPropertyDescriptor(Blob.prototype, 'arrayBuffer');
    const baseAb = abDesc?.value as ((this: Blob) => Promise<ArrayBuffer>) | undefined;
    Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
      if (failReads > 0) {
        failReads--;
        return Promise.reject(oom());
      }
      if (baseAb) return baseAb.call(this);
      return new Promise((ok, fail) => {
        const fr = new FileReader();
        fr.onload = () => ok(fr.result as ArrayBuffer);
        fr.onerror = () => fail(fr.error);
        fr.readAsArrayBuffer(this);
      });
    };
    undo.push(() => (abDesc ? Object.defineProperty(Blob.prototype, 'arrayBuffer', abDesc) : Reflect.deleteProperty(Blob.prototype, 'arrayBuffer')));
    // 그림 주소(jsdom에 없다 — 문서의 견본·미리보기): failUrls번은 메모리 부족으로 던짐
    const u = URL as unknown as Record<string, unknown>;
    const urls = [u.createObjectURL, u.revokeObjectURL];
    let urlN = 0;
    u.createObjectURL = (): string => {
      if (failUrls > 0) {
        failUrls--;
        throw new RangeError('Out of memory');
      }
      return `blob:r269/${++urlN}`;
    };
    u.revokeObjectURL = (): void => undefined;
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
    // ResizeObserver·matchMedia(jsdom에 없다 — 코어 뷰어·덧그림 층·앱 미디어 질의)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    // 캔버스 그리기 문맥: webgl2는 가짜 WebGL2(캔버스마다 하나), 2d는 가짜 2D(뷰 큐브)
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
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
    await settle();
    inner = app as unknown as Inner;
    expect(await inner.ensureViewer()).toBe(true);
    await settle();
  });
  afterAll(() => {
    const a = inner;
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    dispose?.();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/opencad-skp/');
    vi.unstubAllGlobals();
    failReads = 0;
    failUrls = 0;
    crashNext = false;
    sendHook = null;
    for (const f of undo.splice(0).reverse()) f();
  });

  it('(지킴) 보통 열기 — 알림 없이 열리고, 건너뛴 그림이 없으니 그 경고도 없다(뒤 경우의 앞 문서)', async () => {
    const a = inner!;
    const errs = uncaught.length;
    expect(await openCase(a, 'a.skp')).toBe('ok');
    expect([a.doc?.name, noticeText(a), a.els.busy.hidden]).toEqual(['a.skp', '', true]);
    expect(a.doc!.scene.warnings?.some((w) => SKIPPED.test(w)) ?? false).toBe(false);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(가)(다) 해석 워커가 파일을 읽다 메모리가 모자라면(Blob.arrayBuffer — RangeError) 영어 원문 대신 메모리 글로 알리고 앞 문서 그대로 — 살아 있는 워커는 다음 열기에 다시 쓴다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const prev = a.doc;
    const workers = made;
    failReads = 1;
    const text = expectFailed(a, await openCase(a, 'big.skp'), 'big.skp', prev, errs);
    expect(failReads, '거부가 해석 워커의 읽기에 쓰임').toBe(0);
    expect(text, '(가) 메모리 글').toContain(MEMORY);
    expect([text.includes('Array buffer allocation failed'), text.includes('읽지 못했습니다')], '(가) 영어 원문 없음 · (다) 「읽지 못했습니다」와 섞지 않음').toEqual([false, false]);
    expect(made, '(나) 응답한 워커는 살아 있어 그대로 쓴다(새로 만들지 않음)').toBe(workers);
    a.closeNotice();
  });

  it('(가)(나) 해석 워커가 글 없이 죽으면(error 사건 — 메모리 부족 꼴) 메모리 글로 알리고 앞 문서 그대로, 다음 열기는 새 워커로 열린다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const prev = a.doc;
    const workers = made;
    crashNext = true;
    const text = expectFailed(a, await openCase(a, 'crash.skp'), 'crash.skp', prev, errs);
    expect(text).toContain(MEMORY);
    a.closeNotice();
    expect(await openCase(a, 'after-crash.skp')).toBe('ok');
    expect([a.doc?.name, noticeText(a), made], '(나) 죽은 워커를 버리고 새 워커로 열림').toEqual(['after-crash.skp', '', workers + 1]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(가)(다) 해석 워커가 결과를 화면으로 옮기지 못하면(DataCloneError — out of memory) 메모리 글로 알리고 앞 문서 그대로', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const prev = a.doc;
    sendHook = (data) => {
      if ((data as { type?: string }).type === 'done') throw cloneOom();
    };
    let text: string;
    try {
      text = expectFailed(a, await openCase(a, 'clone.skp'), 'clone.skp', prev, errs);
    } finally {
      sendHook = null;
    }
    expect(text).toContain(MEMORY);
    expect(text, '(가) 영어 원문 없음').not.toContain('cloned');
    a.closeNotice();
  });

  it('(라) 모르는 꼴로 건너뛴 그림은 조용히 빠지지 않는다 — 장면 경고(까닭이 맞는 글 — 522차)와 상태 막대 경고 수에 든다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    // 첫 PNG 그림의 표지를 깨 브라우저가 그릴 수 없는 꼴로(해석기가 그 그림을 건너뛴다)
    const bytes = STORED.slice();
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const at = bytes.findIndex((_, i) => sig.every((v, j) => bytes[i + j] === v));
    expect(at).toBeGreaterThan(0);
    bytes[at + 1] = 0;
    expect(await openCase(a, 'skipped.skp', bytes)).toBe('ok');
    const d = a.doc!;
    expect([d.name, noticeText(a)]).toEqual(['skipped.skp', '']);
    const warns = d.scene.warnings ?? [];
    expect(warns.filter((w) => SKIPPED.test(w)), '(라) 건너뛴 그림 경고 — 모르는 꼴만').toEqual([warns.find((w) => UNKNOWN.test(w))]);
    expect([a.els.stWarn.hidden, a.els.stWarn.textContent], '상태 막대 경고 수').toEqual([false, `경고 ${warns.length + d.coreIssues.length}`]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(나)(다) 화면 쪽에서 문서 그림 주소를 만들다 메모리가 모자라면(createObjectURL) 열지 못했다고 알리고 「읽지 못했습니다」와 섞지 않으며, 앞 문서 그대로', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const prev = a.doc;
    failUrls = 1;
    const text = expectFailed(a, await openCase(a, 'urls.skp'), 'urls.skp', prev, errs);
    expect(failUrls).toBe(0);
    expect(text).not.toContain('읽지 못했습니다');
    a.closeNotice();
  });

  it('(가) 3D 보기에 올리다 코어 setScene이 던지면(메모리) 여는 중에 남지 않고 알리며, 다음 열기는 알림 없이 열린다 — 앞 문서가 남는지는 코어 몫(지금 꼴을 적는다)', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const prev = a.doc;
    const v = a.viewer!;
    const real = v.setScene;
    v.setScene = function () {
      v.setScene = real;
      throw oom();
    };
    let ended: string;
    try {
      ended = await openCase(a, 'upload.skp');
    } finally {
      v.setScene = real;
    }
    expect(ended).toBe('ok');
    expect(noticeText(a)).toContain('"upload.skp" 파일을 열지 못했습니다');
    expect([a.els.busy.hidden, a.busy, a.parsingSeq]).toEqual([true, false, 0]);
    // 지금 꼴: 앱은 setScene 앞에서 문서를 바꿔 둔다(코어가 장면을 반쯤 바꾼 뒤 던지면 앞 문서를 되돌릴 길이 없다 — 코어 몫, progress 표)
    console.info(`[r269] setScene 실패 뒤 문서: ${a.doc === prev ? '앞 문서' : a.doc?.name}`);
    a.closeNotice();
    expect(await openCase(a, 'after-upload.skp')).toBe('ok');
    expect([a.doc?.name, noticeText(a), a.els.busy.hidden]).toEqual(['after-upload.skp', '', true]);
    expect(uncaught.slice(errs)).toEqual([]);
  });
});
