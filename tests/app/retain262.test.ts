// @vitest-environment jsdom
/**
 * 262차: 옛 문서 메모리 남음 감사(STEP 260차와 같은 주제 — 254차 쌓이는 듣기·259차 그림 주소 풀기의 짝, 기능 쪽 견딤).
 * 기준: 새 문서를 열면 옛 문서(SkpDoc·장면·메시의 큰 배열·무늬 ImageBitmap·다시 칠한 무늬·견본·그림 주소·측정 기록·고른 것·다시 칠하기 원천)가
 * 앱에서 닿는 자리에 남지 않고, 무늬 ImageBitmap은 close, 그림 주소(URL.createObjectURL)는 revoke 된다.
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 그리기 문맥만 가짜 WebGL2, 해석 워커는 같은 스레드 — reentry261 꼴)에서
 * 작은 문서 A(예제 바이트 — 무늬 셋·그림 아홉, 무늬 그림은 가짜 ImageBitmap)를 열어 고르기·측정·다시 칠하기(문맥을 잃은 동안 쥔 손질 결과)·그림 저장 상자·
 * 「다시 시도」 알림을 한 번씩 쓰고 B를 연 뒤, 앱 객체에서 닿는 것을 따라가는 걸음(넓이 우선·이미 본 것은 Set·한도 20만 — 넘으면 실패가 아니라 「한도」로 적음,
 * DOM 마디·창·jsdom 객체·코어 뷰어 안은 건너뜀, Map·Set·배열·객체 속성을 따라감, 함수(닫힌 함수)·약속 안은 못 따라감 — 셈만)으로
 * A 객체·A의 메시 배열·A의 무늬(===)에 닿지 않는지와 가짜 ImageBitmap close·가짜 주소 revoke 셈을 본다. gc는 부르지 않는다(도달 가능성·close·revoke 셈만).
 * 밀린 열기: 문서 C의 해석 결과가 화면에 온 바로 그때 D를 열면(C는 보이지 않고 끝남) C의 무늬 그림도 닫는다(262차 고침 — 전에는 GC까지 GPU·화면 밖 메모리를 쥐었다).
 * 코어 뷰어 안(setScene으로 바뀐 뒤 옛 장면을 쥐는지)은 코어 몫이라 같은 걸음으로 세어 보고만 한다(가짜 WebGL2는 건너뜀).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { CONTEXT_LOST_TITLE, prepareRelease, type ReleaseSource } from '../../src/app/release';
import type { ParseResult, RecolorResult } from '../../src/app/protocol';
import type { MeasureToolResult } from '../../src/app/measure';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

// ───────────────────────── 가짜 무늬 그림·가짜 주소 ─────────────────────────

/** 가짜 ImageBitmap(닫은 수를 센다) */
interface FakeBitmap {
  width: number;
  height: number;
  closed: number;
  close(): void;
}
/** 가짜 무늬 그림: 주인(문서 이름·쓰임)마다 */
const bitmaps = new Map<string, FakeBitmap[]>();
function bitmap(owner: string): FakeBitmap {
  const b: FakeBitmap = {
    width: 4,
    height: 4,
    closed: 0,
    close() {
      b.closed++;
    },
  };
  bitmaps.set(owner, [...(bitmaps.get(owner) ?? []), b]);
  return b;
}
const asBitmap = (b: FakeBitmap): ImageBitmap => b as unknown as ImageBitmap;
/** 살아 있는 임시 주소(만들면 넣고 풀면 뺀다) */
const live = new Set<string>();

// ───────────────────────── 해석 워커를 같은 스레드에서(reentry261 꼴 — 결과 무늬에 가짜 그림을 단다) ─────────────────────────

let current: FakeParseWorker | null = null;
/** 요청 id → 파일 이름(가짜 무늬 그림에 문서 이름을 단다) */
const names = new Map<number, string>();
/** 해석 결과(done)를 화면에 넘긴 바로 뒤에 부를 것(파일 이름마다 — 밀린 열기 흉내) */
const afterDone = new Map<string, () => void>();
/** 워커 쪽 self 흉내: 워커 모듈이 onmessage를 달고 postMessage로 답한다 */
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
/** 해석 워커 흉내(같은 스레드). 풀기·지문·손질 워커는 만들지 못한다(같은 스레드에서 하거나 화면에서 한다) */
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    current = this;
  }
  postMessage(data: unknown): void {
    if (this.dead) return;
    const m = data as { type?: string; id?: number; name?: string };
    if (m?.type === 'open') names.set(m.id!, m.name!);
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  deliver(data: unknown): void {
    if (this.dead) return;
    const m = data as { type?: string; id?: number; result?: ParseResult };
    const name = m?.type === 'done' ? names.get(m.id!) : undefined;
    // 워커가 푼 무늬 그림(브라우저는 ImageBitmap — jsdom은 풀지 못해 바이트만)을 가짜 그림으로
    if (name !== undefined) for (const t of m.result?.scene.textures ?? []) t.bitmap = asBitmap(bitmap(name));
    this.onmessage?.({ data } as MessageEvent);
    if (name !== undefined) afterDone.get(name)?.();
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
  }
}

// ───────────────────────── 도달 가능성 걸음 ─────────────────────────

/** 걸음 한도(본 객체 수) — 넘으면 실패가 아니라 「한도」로 적는다 */
const LIMIT = 200_000;
interface Walked {
  /** 본 객체 수(함수·약속 포함) */
  seen: number;
  capped: boolean;
  /** 닫힌 함수(안은 못 따라감) · 약속(안은 못 따라감) */
  fns: number;
  promises: number;
  /** 닿은 과녁: 「무엇 ← 길」 */
  hits: string[];
  all: Set<object>;
}
/** jsdom 객체(바깥 껍질·안쪽 구현 — 따라가면 jsdom 안을 다 걷는다) */
const jsdomObject = (o: object): boolean => Object.getOwnPropertySymbols(o).some((s) => s.description === 'impl' || s.description === 'wrapper');
const keyText = (k: unknown): string => (typeof k === 'string' ? JSON.stringify(k).slice(0, 40) : typeof k === 'number' ? String(k) : `‹${typeof k}›`);

/**
 * root에서 닿는 것을 넓이 우선으로 따라간다(이미 본 것은 Set). DOM 마디·창·jsdom 객체·skip에 든 것(코어 뷰어)·더 건너뛸 꼴(skipKind)은 건너뛰고,
 * 함수·약속·약한 표(WeakMap·WeakSet·WeakRef — 통과 꼴)는 안을 따라가지 않는다. 형식 배열은 그 버퍼도 과녁과 견준다. 속성은 값만(getter는 부르지 않음)
 */
function walk(root: object, targets: ReadonlyMap<object, string>, skip: ReadonlySet<object> = new Set(), skipKind?: (o: object) => boolean): Walked {
  const out: Walked = { seen: 1, capped: false, fns: 0, promises: 0, hits: [], all: new Set([root]) };
  const queue: { o: object; path: string }[] = [{ o: root, path: '앱' }];
  const visit = (v: unknown, path: string): void => {
    if (v === null || (typeof v !== 'object' && typeof v !== 'function')) return;
    if (out.all.has(v)) return;
    out.all.add(v);
    out.seen++;
    const hit = targets.get(v);
    if (hit !== undefined) {
      out.hits.push(`${hit} ← ${path}`);
      return;
    }
    if (typeof v === 'function') {
      out.fns++;
      return;
    }
    if (skip.has(v) || v === globalThis || v instanceof Node || v instanceof Event || jsdomObject(v) || skipKind?.(v)) return;
    if (ArrayBuffer.isView(v)) {
      const b = targets.get(v.buffer);
      if (b !== undefined) out.hits.push(`${b} ← ${path}.buffer`);
      return;
    }
    if (v instanceof ArrayBuffer) return;
    if (v instanceof Promise) {
      out.promises++;
      return;
    }
    if (v instanceof WeakMap || v instanceof WeakSet || v instanceof WeakRef) return;
    if (out.seen > LIMIT) {
      out.capped = true;
      return;
    }
    queue.push({ o: v, path });
  };
  for (let i = 0; i < queue.length; i++) {
    const { o, path } = queue[i]!;
    if (o instanceof Map)
      for (const [k, x] of o) {
        visit(k, `${path}‹열쇠›`);
        visit(x, `${path}.get(${keyText(k)})`);
      }
    else if (o instanceof Set) for (const x of o) visit(x, `${path}‹항목›`);
    const arr = Array.isArray(o);
    for (const key of Reflect.ownKeys(o)) {
      if (arr && key === 'length') continue;
      const d = Object.getOwnPropertyDescriptor(o, key);
      if (d && 'value' in d) visit(d.value, arr ? `${path}[${String(key)}]` : `${path}.${String(key)}`);
    }
  }
  return out;
}

/** 문서의 과녁: 문서·장면·나무·그림 주소 묶음, 메시·선·점 묶음과 그 형식 배열(위치·법선·무늬 좌표·색인 — 버퍼까지), 무늬와 그 그림, 더 쥔 것 */
function docTargets(d: SkpDoc, tag: string, extra: [unknown, string][] = []): Map<object, string> {
  const t = new Map<object, string>();
  const add = (o: unknown, what: string): void => {
    if (o && (typeof o === 'object' || typeof o === 'function') && !t.has(o)) t.set(o, what);
  };
  add(d, `${tag} 문서`);
  add(d.scene, `${tag} 장면`);
  add(d.tree, `${tag} 나무`);
  add(d.images, `${tag} 그림 주소 묶음`);
  const groups: [string, readonly object[]][] = [
    ['메시', d.scene.meshes],
    ['선', d.scene.lines],
    ['점', d.scene.points ?? []],
  ];
  for (const [kind, list] of groups) {
    add(list, `${tag} ${kind} 목록`);
    list.forEach((m, i) => {
      add(m, `${tag} ${kind}[${i}]`);
      for (const [k, v] of Object.entries(m))
        if (ArrayBuffer.isView(v) && v.byteLength) {
          add(v, `${tag} ${kind}[${i}].${k}`);
          add(v.buffer, `${tag} ${kind}[${i}].${k} 버퍼`);
        }
    });
  }
  for (const [i, x] of (d.scene.textures ?? []).entries()) {
    add(x, `${tag} 무늬[${i}]`);
    add(x.bitmap, `${tag} 무늬 그림[${i}]`);
    if (x.data?.byteLength) add(x.data, `${tag} 무늬 바이트[${i}]`);
  }
  for (const [o, what] of extra) add(o, what);
  return t;
}

// ───────────────────────── 실제 앱 ─────────────────────────

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  notice: unknown;
  measureLog: readonly MeasureToolResult[];
  exportDialog: { isOpen: boolean } | null;
  /** 문맥 잃음·되찾음 지켜보기(release.ts — 놓아 올린 문서·다시 손질하는 동안 쥔 결과) */
  ctxWatch: {
    setSource(s: ReleaseSource | null): void;
    lost(): void;
    restored(need: { meshes: string[]; textures: string[] }): void;
    done(): void;
    src: ReleaseSource | null;
    stash: { src: ReleaseSource; res: RecolorResult } | null;
  } | null;
  els: { busy: HTMLElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  onPick(p: unknown): void;
  onMeasure(m: MeasureToolResult | null): void;
  loadFailed(name: string, retry: () => unknown, error: unknown): void;
  savePng(): void;
}

const SAMPLE = sampleSkpBytes();
const skp = (name: string): File => new File([SAMPLE as BlobPart], name);
const undo: (() => void)[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let app: Inner;
/** 화면에 올린 문서 이름(setDoc — 차례대로) */
const shown: string[] = [];

/** 여는 중 덮개·해석 표시가 남지 않음 */
const idle = (a: Inner, what: string): void => void expect.soft([a.els.busy.hidden, a.busy, a.parsingSeq], `${what} — 여는 중 덮개·해석 표시가 남지 않음`).toEqual([true, false, 0]);

/** 파일을 열어 화면에 올릴 때까지 */
async function open(a: Inner, name: string): Promise<SkpDoc> {
  await a.openFile(skp(name));
  await until(() => a.doc?.name === name && !a.busy, `${name}을(를) 여는 중`);
  await settle();
  return a.doc!;
}

/** 보고 한 줄: 콘솔과 시험 meta(지나간 시험의 콘솔 글은 기본 보고에서 숨으므로 — JSON 보고의 meta.walk262) */
function note(task: { meta: object }, line: string): void {
  const m = task.meta as Record<string, unknown>;
  m.walk262 = [...((m.walk262 as string[] | undefined) ?? []), line];
  console.info(`[262차] ${line}`);
}
/** 걸음 요약(본 객체·닫힌 함수·약속 수, 한도, 닿은 수) */
const told = (task: { meta: object }, what: string, w: Walked): void =>
  note(task, `${what}: 본 객체 ${w.seen} · 닫힌 함수 ${w.fns} · 약속 ${w.promises}${w.capped ? ' · 한도' : ''} · 닿음 ${w.hits.length}`);

describe('262차: 실제 앱 — 새 문서를 열면 옛 문서·그 배열·무늬에 닿지 않고 무늬는 닫히며 주소는 풀린다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·치수 끝 표시·속성 사전 칸·그림 저장)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/dimmarks'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
    // 해석 워커 모듈: 맨 위에서 self를 쥐므로(const ctx = self) 불러오는 동안만 self를 흉내 칸으로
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
    // jsdom Blob에는 arrayBuffer가 없다(해석기가 읽는다 — FileReader로)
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
    // 임시 주소(jsdom에 없다 — 문서의 견본·미리보기): 만든 것·푼 것을 센다
    const u = URL as unknown as Record<string, unknown>;
    const saved = [u.createObjectURL, u.revokeObjectURL];
    let n = 0;
    u.createObjectURL = (): string => {
      const s = `blob:r262/${++n}`;
      live.add(s);
      return s;
    };
    u.revokeObjectURL = (s: string): void => void live.delete(s);
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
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
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const s = new SkpViewerApp(root);
    s.mount();
    app = s as unknown as Inner;
    // 화면에 올린 문서를 적는다(앱 안 부름 this.setDoc — 인스턴스 칸이 원형을 가린다)
    const inner = s as unknown as { setDoc: (...x: unknown[]) => unknown };
    const setDoc = inner.setDoc.bind(s);
    inner.setDoc = (...x: unknown[]) => {
      shown.push((x[0] as SkpDoc).name);
      return setDoc(...x);
    };
    expect(await app.ensureViewer()).toBe(true);
    await until(() => !!app.measureTool && !!app.ctxWatch, '측정 도구·문맥 복구 지켜보기를 만드는 중');
    await settle();
  });
  afterAll(() => {
    app?.measureTool?.dispose();
    app?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('문서 A를 쓰고(고르기·측정·다시 칠하기·그림 저장 상자·「다시 시도」 알림) B를 열면 앱에서 A·A의 배열·무늬에 닿지 않고, A의 무늬 그림은 닫히고 주소는 풀린다', async ({ task }) => {
    const a = app;
    const errs = uncaught.length;
    const w = a.ctxWatch!;
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const fileA = skp('a.skp');
      await a.openFile(fileA);
      await until(() => a.doc?.name === 'a.skp' && !a.busy, 'A를 여는 중');
      await settle();
      const A = a.doc!;
      // 시험이 뜻이 있으려면: A에 무늬(가짜 그림)와 그림 주소(견본·미리보기)가 있다
      expect(A.scene.textures?.length, 'A의 무늬(예제)').toBeGreaterThan(0);
      expect(A.images?.urls.length, 'A의 그림 주소(예제)').toBeGreaterThan(0);
      // 고르기(3D에서 누름 — 측정 도구를 켜지 않은 때)
      a.onPick({ kind: 'mesh', id: A.scene.meshes[0]!.id, index: 0, point: [0, 0, 0] });
      expect.soft(A.selection, 'A에서 고른 것').not.toBeNull();
      // 측정(줄자 결과 — 최근 측정 기록)
      const tape: MeasureToolResult = { kind: 'tape', a: [0, 0, 0], b: [1000, 0, 0], distance: 1000, dx: 1000, dy: 0, dz: 0 };
      a.onMeasure(tape);
      expect(a.measureLog).toHaveLength(1);
      // 다시 칠하기: 놓아 올린 문서처럼 무늬 바이트를 Blob으로 쥐어 주고(견본 주소도 그 Blob 주소로 바뀜), 문맥을 잃은 동안 손질한 결과(가짜 그림)를 쥔다 — 새 문서가 거둘 것
      const held = prepareRelease(A);
      const src: ReleaseSource = { scene: A.scene, textures: held, textureLimit: 1024 };
      w.setSource(src);
      w.lost();
      const recolored = bitmap('a.skp 다시 칠함');
      const res = { textures: [{ id: held[0]?.id ?? 'x', bitmap: asBitmap(recolored), width: 4, height: 4 }], ms: 1 } as RecolorResult;
      w.stash = { src, res };
      // 그림 저장 상자(열어 둔 채)
      document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]')!.click();
      await until(() => !!document.querySelector('.export-dialog'), '그림 저장 상자가 열리기를');
      // 「다시 시도」 알림(받기 실패 — 알림의 버튼이 다시 받는 함수를 쥔다)
      a.loadFailed('그림 저장', () => a.savePng(), new Error('262차 시험'));
      expect(a.els.notice.querySelectorAll('.mini-btn').length, '「다시 시도」 버튼').toBe(1);
      await settle();
      // A의 그림 주소(다시 칠하기 준비가 바꾼 견본 주소까지)와 무늬 그림 — B를 연 뒤 견준다
      const urlsA = [...A.images!.urls];
      const bmpsA = [...(bitmaps.get('a.skp') ?? [])];
      expect(urlsA.filter((x) => !live.has(x)), 'A의 주소는 여는 동안 살아 있음').toEqual([]);
      expect(bmpsA.map((b) => b.closed), 'A의 무늬 그림은 여는 동안 닫지 않음').toEqual(bmpsA.map(() => 0));
      const targets = docTargets(A, 'A', [
        [fileA, 'A 파일'],
        [tape, 'A 측정 결과'],
        [A.selection, 'A 고른 것'],
        [src, 'A 다시 칠하기 원천'],
        [held, 'A 쥔 무늬 목록'],
        ...held.map((h, i): [unknown, string] => [h.blob, `A 쥔 무늬 바이트[${i}]`]),
        [res, 'A 다시 칠한 결과'],
        [recolored, 'A 다시 칠한 그림'],
      ]);
      // 대조: 걸음이 과녁을 찾는다(B를 열기 전 앱은 A 문서·측정 기록·다시 칠하기 원천·쥔 결과를 쥔다 — 닿은 과녁 안은 더 걷지 않는다)
      const pre = walk(a as unknown as object, targets, new Set([a.viewer!]));
      told(task, `B를 열기 전 앱에서(대조 — 과녁 ${targets.size})`, pre);
      expect(['A 문서', 'A 측정 결과', 'A 다시 칠하기 원천', 'A 다시 칠한 결과'].filter((t) => !pre.hits.some((h) => h.startsWith(`${t} ←`))), '대조 — 걸음이 A의 것에 닿음').toEqual([]);

      const B = await open(a, 'b.skp');
      // B가 같은 상수(공용 꼴)를 쥐면 과녁에서 뺀다(A만의 것만 센다)
      const shared = [...walk(B, new Map()).all].filter((o) => targets.delete(o)).length;
      expect.soft(shared, 'A와 B가 함께 쥐는 과녁(상수)').toBe(0);
      const r = walk(a as unknown as object, targets, new Set([a.viewer!]));
      told(task, `B를 연 뒤 앱에서(과녁 ${targets.size})`, r);
      expect.soft(r.hits, '(남음) 앱에서 A 문서·장면·메시 배열·무늬·측정·고른 것·다시 칠하기에 닿지 않음').toEqual([]);
      expect.soft(bmpsA.filter((b) => !b.closed).length, '(close) A의 무늬 그림을 모두 닫음').toBe(0);
      expect.soft(recolored.closed, '(close) A를 다시 칠한 그림(문맥을 잃은 동안 쥔 결과)을 닫음').toBeGreaterThan(0);
      expect.soft(urlsA.filter((x) => live.has(x)), '(revoke) A의 그림 주소(견본·미리보기·다시 칠하기 견본)를 모두 풂').toEqual([]);
      // 바르게: B의 것은 그대로(지금 문서의 그림·주소를 닫거나 풀지 않음)
      expect.soft((bitmaps.get('b.skp') ?? []).filter((b) => b.closed).length, 'B의 무늬 그림은 닫지 않음').toBe(0);
      expect.soft(B.images!.urls.filter((x) => !live.has(x)), 'B의 그림 주소는 살아 있음').toEqual([]);
      // 닫힌 함수 안은 못 따라가므로 겉으로: 알림(다시 시도 버튼을 쥔 상자)·그림 저장 상자·측정 기록·다시 칠하기 원천·쥔 결과가 비었다.
      // 299차: 이 시험은 w.lost()로 문맥 잃음을 흉내 낸 채(되찾음은 아래 finally) B를 연다 — 잃은 동안 연 새 문서는 앞 문서를 거둘 때(setSource(null))
      // 잃음 안내를 다시 띄우므로(release.ts setSource — 전에는 빈 3D 보기에 안내 없음) 알림 칸에는 A의 「다시 시도」 알림 대신 잃음 안내(버튼 없음 — A를 쥐지 않음)가 뜬다
      const n = a.notice as { kind: string; title: string[] } | null;
      expect.soft(
        [a.els.notice.hidden, n?.kind, n?.title.join(''), a.els.notice.querySelectorAll('.mini-btn').length, a.exportDialog?.isOpen, a.measureLog.length, w.src, w.stash],
        'B를 연 뒤 알림(잃음 안내 — 다시 시도 버튼 없음)·상자·측정 기록·다시 칠하기',
      ).toEqual([false, 'info', CONTEXT_LOST_TITLE, 0, false, 0, null, null]);
      expect.soft(shown.slice(-2), '화면에 올린 문서').toEqual(['a.skp', 'b.skp']);
      idle(a, 'B를 연 뒤');
      // 코어 몫(보고만): 코어 뷰어 안에서 A에 닿는 곳(가짜 WebGL2는 건너뜀)
      const core = walk(a.viewer!, targets, new Set(), (o) => o instanceof FakeGL);
      told(task, `코어 몫(보고만) — 코어 뷰어에서 A에${core.hits.length ? ` (${core.hits.slice(0, 3).join(' · ')})` : ''}`, core);
    } finally {
      quiet.mockRestore();
      // 흉내 낸 문맥 잃음을 되찾음으로 끝낸다(다음 시험에 「잃음」이 새지 않게)
      w.restored({ meshes: [], textures: [] });
      w.done();
    }
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('밀린 열기 — C의 해석 결과가 화면에 온 바로 그때 D를 열면 C는 올리지 않고 끝나며 C의 무늬 그림도 닫는다(전에는 GC까지 쥐었다), 앞 문서는 D가 바꾼다', async ({ task }) => {
    const a = app;
    const errs = uncaught.length;
    const prev = a.doc!;
    const prevBmps = [...(bitmaps.get(prev.name) ?? [])];
    const prevUrls = [...(prev.images?.urls ?? [])];
    const prevTargets = docTargets(prev, '앞 문서');
    // C의 결과를 화면에 넘긴 바로 그때(같은 매크로 작업 — openBlob이 결과를 받아 차례를 보기 전) D를 연다
    afterDone.set('c.skp', () => {
      afterDone.delete('c.skp');
      void a.openFile(skp('d.skp'));
    });
    await a.openFile(skp('c.skp'));
    await until(() => a.doc?.name === 'd.skp' && !a.busy, 'D를 여는 중');
    await settle();
    const C = bitmaps.get('c.skp') ?? [];
    expect(C.length, 'C의 무늬 그림(가짜 — 결과가 화면에 왔다)').toBeGreaterThan(0);
    expect.soft(shown.slice(-1), 'C는 올리지 않고 D만 올림').toEqual(['d.skp']);
    expect.soft(C.filter((b) => !b.closed).length, '(close) 보이지 않고 끝난 C의 무늬 그림을 닫음').toBe(0);
    expect.soft((bitmaps.get('d.skp') ?? []).filter((b) => b.closed).length, 'D의 무늬 그림은 닫지 않음').toBe(0);
    // 앞 문서는 D가 바꿈: 닿지 않음·무늬 닫음·주소 풂
    const r = walk(a as unknown as object, prevTargets, new Set([a.viewer!]));
    told(task, `D를 연 뒤 앱에서(앞 문서 과녁 ${prevTargets.size})`, r);
    expect.soft(r.hits, '(남음) 앱에서 앞 문서에 닿지 않음').toEqual([]);
    expect.soft([prevBmps.filter((b) => !b.closed).length, prevUrls.filter((x) => live.has(x))], '(close·revoke) 앞 문서의 무늬 그림·그림 주소').toEqual([0, []]);
    idle(a, 'C가 밀린 뒤 D');
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });
});
