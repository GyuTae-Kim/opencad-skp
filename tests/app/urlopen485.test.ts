// @vitest-environment jsdom
/**
 * 485차 ①②: 주소(링크 ?open=·처음 화면 「주소로 열기」)로 연 파일.
 * ① 최근 문서에 넣음 — 근거: SketchUp iPad 도움말 「Working with SketchUp Files」(주소는 .runtime/r485/progress.md) — 처음 화면에
 *    최근 파일이 들고, 다른 곳의 파일을 열어도(Open from) 처음 화면에 그 파일 타일이 생김(어디서 왔든 연 파일). → 파일 열기와 같은 넣기(받은 이름·받은 바이트).
 *    전에는 주소로 연 파일은 최근 문서에 들지 않았다. 받기 실패·해석 실패는 넣지 않음(대조), 로컬 파일 열기는 지금 그대로(대조).
 * ② 느린 받기의 바이트 진행 — 근거: Jake Archibald 「Fetch streams are great, but not for measuring upload/download progress」(압축 응답은 Content-Length가
 *    압축 크기·읽은 조각은 푼 바이트) + 353차 공통 기준 ①(같은 열기 안 뒤로 감 0 — 받기 %를 막대에 쓰면 해석 1%로 뒤로 감)·③(모름 꼴이면 % 글 0).
 *    받은 바이트 / 전체(Content-Length)를 단계 글에, 막대는 모름 꼴(aria-valuenow 없음) 그대로. 길이 없음·압축·몸 읽개 없음은 지금 글 그대로,
 *    받은 수가 길이를 넘으면 지금 글로 되돌림. 진행 글을 바꿔도 받기를 끊지 않음(setBusy의 273차 urlAbort — 다 받아 엶).
 * 실제 앱(SkpViewerApp.mount) — 3D 코어·해석 워커·올리기는 가짜(progress353 꼴), 가짜 fetch(몸 읽개가 읽힐 때마다 그때 단계 글을 적음), 메모리 최근 문서.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { RecentStore, type RecentBackend, type RecentEntry } from '../../src/app/recent';

type CoreModule = typeof import('../../src/app/core');
type Scene = ReturnType<typeof skpToScene>;

interface Inner {
  doc: { name: string } | null;
  els: { busyStage: HTMLElement; busyBar: HTMLElement };
  client: { open: (name: string, file: Blob) => Promise<unknown>; cancel: () => void };
  recent: RecentStore;
  setDoc(d: { name: string }): Promise<void>;
  ensureViewer(): Promise<boolean>;
  closeNotice(): void;
  openFile(file: File): Promise<boolean>;
  openUrl(url: string): Promise<void>;
}

/** 가짜 받기 한 꼴: 상태·머리·몸 조각 크기(없으면 몸 읽개 없음 — blob만) */
interface Spec {
  status?: number;
  headers?: Record<string, string>;
  chunks?: number[];
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const never = <T>(): Promise<T> => new Promise<T>(() => {});
let a: Inner;
let specs: Record<string, Spec> = {};
/** 몸 읽개를 읽을 때마다 그때 덮개 단계 글(aria-valuenow가 있으면 [값]) */
let seen: string[] = [];
/** 해석 워커에 넘긴 파일 크기 */
let sizes: number[] = [];
/** 최근 문서에 넣은 이름(메모리 바탕 put) */
let kept: string[] = [];
let parseFails = false;

const stage = (): string => {
  const now = a.els.busyBar.parentElement!.getAttribute('aria-valuenow');
  return `${a.els.busyStage.textContent ?? ''}${now === null ? '' : ` [${now}]`}`;
};

async function fakeFetch(input: RequestInfo | URL): Promise<Response> {
  const url = String(input);
  const s = specs[url.slice(url.lastIndexOf('/') + 1)] ?? {};
  const parts = (s.chunks ?? [64]).map((n) => new Uint8Array(n));
  const all = new Blob(parts);
  const status = s.status ?? 200;
  const reader = {
    read: async () => {
      seen.push(stage());
      const value = parts.shift();
      return value ? { done: false, value } : { done: true, value: undefined };
    },
  };
  return { ok: status < 300, status, url, headers: new Headers(s.headers ?? {}), body: s.chunks ? { getReader: () => reader } : null, blob: async () => all } as unknown as Response;
}

function memBackend(): RecentBackend {
  const rows = new Map<string, RecentEntry>();
  const bytes = new Map<string, Blob>();
  return {
    entries: async () => [...rows.values()].map((e) => ({ ...e })),
    put: async (e, d) => {
      kept.push(e.name);
      rows.set(e.id, { ...e });
      bytes.set(e.id, d instanceof Blob ? d : new Blob([d]));
    },
    touch: async (e) => void rows.set(e.id, { ...e }),
    data: async (id) => bytes.get(id) ?? null,
    dataKeys: async () => [...bytes.keys()],
    remove: async (ids) => {
      for (const id of ids) {
        rows.delete(id);
        bytes.delete(id);
      }
    },
    clear: async () => {
      rows.clear();
      bytes.clear();
    },
  };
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

const at = (p: string): string => `${location.origin}/opencad-skp/models/${p}`;

/** ① [경우, 받기 꼴(파일 이름 → 꼴), 하는 일, 최근 문서에 든 이름] */
const RECENT: [string, Record<string, Spec>, (x: Inner) => Promise<unknown>, string[]][] = [
  ['주소로 연 파일 — 최근 문서에(받은 이름)', {}, (x) => x.openUrl(at('link.skp')), ['link.skp']],
  ['서버가 준 이름(Content-Disposition) — 그 이름으로', { 'cd.skp': { headers: { 'content-disposition': 'attachment; filename="server.skp"' } } }, (x) => x.openUrl(at('cd.skp')), ['server.skp']],
  ['대조 — 받기 실패(503)는 넣지 않음', { 'e503.skp': { status: 503 } }, (x) => x.openUrl(at('e503.skp')), []],
  ['대조 — 해석 실패는 넣지 않음', { 'bad.skp': {} }, (x) => x.openUrl(at('bad.skp')), []],
  ['대조 — 로컬 파일 열기는 지금처럼 넣음', {}, (x) => x.openFile(new File([new Uint8Array(64)], 'local.skp')), ['local.skp']],
];

/** ② [경우, 받기 꼴, 몸을 읽을 때마다 본 단계 글] */
const BYTES: [string, Spec, string[]][] = [
  ['길이 있음 — 받은 바이트 / 전체가 단계 글에(막대는 모름 꼴)', { headers: { 'content-length': '64' }, chunks: [40, 24] }, ['파일 받는 중', '파일 받는 중 · 40 B / 64 B', '파일 받는 중 · 64 B / 64 B']],
  ['받은 수가 길이를 넘으면 — 지금 글로 되돌림', { headers: { 'content-length': '50' }, chunks: [40, 24] }, ['파일 받는 중', '파일 받는 중 · 40 B / 50 B', '파일 받는 중']],
  ['대조 — 길이 없음은 지금 꼴(한 번에)', { chunks: [40, 24] }, []],
  ['대조 — 압축(Content-Encoding)은 길이가 압축 크기라 지금 꼴', { headers: { 'content-length': '30', 'content-encoding': 'gzip' }, chunks: [40, 24] }, []],
  ['대조 — 몸 읽개 없는 응답은 지금 꼴', { headers: { 'content-length': '64' } }, []],
];

beforeAll(async () => {
  vi.resetModules();
  vi.doMock('../../src/app/core', async (importOriginal) => ({ ...(await importOriginal<CoreModule>()), loadViewerCore: never, loadMeasure: never, loadRelease: () => Promise.resolve(null) }));
  vi.stubGlobal('fetch', fakeFetch);
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
    return type === '2d' ? fake2d() : null;
  } as typeof getContext;
  const mod = await import('../../src/app/app');
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new mod.SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  a.client.open = async (name, file) => {
    sizes.push(file.size);
    if (parseFails || name === 'bad.skp') throw new Error('SketchUp 파일이 아닙니다');
    return { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }) as Scene, ms: 1 };
  };
  a.client.cancel = () => {};
  a.ensureViewer = async () => true;
  a.setDoc = async (d) => void (a.doc = d);
  HTMLCanvasElement.prototype.getContext = getContext;
});
afterAll(() => {
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
  vi.doUnmock('../../src/app/core');
});

describe('485차 ① 주소로 연 파일을 최근 문서에', () => {
  it.each(RECENT)('%s', async (_case, spec, act, want) => {
    specs = spec;
    kept = [];
    a.recent = new RecentStore(memBackend());
    a.doc = null;
    a.closeNotice();
    await act(a);
    if (want.length) await until(() => kept.length >= want.length, '최근 문서 넣기');
    expect(kept).toEqual(want);
  });
});

describe('485차 ② 느린 받기의 바이트 진행', () => {
  it.each(BYTES)('%s', async (_case, spec, want) => {
    specs = { 'slow.skp': spec };
    seen = [];
    sizes = [];
    a.doc = null;
    a.closeNotice();
    await a.openUrl(at('slow.skp'));
    // 진행 글을 바꿔도 받기를 끊지 않고 다 받은 바이트로 엶
    expect([seen, sizes, (a.doc as Inner['doc'])?.name]).toEqual([want, [64], 'slow.skp']);
  });
});
