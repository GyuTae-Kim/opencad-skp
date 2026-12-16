// @vitest-environment jsdom
/**
 * 353차 (A): 진행 표시 정확성 감사(NC 339·STEP 350·DWG 461차와 같은 주제 — 공통 기준 ①~⑤).
 * 진행을 보이는 일 12(.runtime/r353/progress-table.md): 여는 중 덮개(role=progressbar 0~100 aria-valuenow·단계 글 「단계 · N%」 — 파일 열기·큰 모형 나눠 올리기·
 * 주소로 열기·최근 문서·공유 받은 파일·예제·여러 파일·다시 하기·「취소」), 그림 저장 창 상태 글(「그림 만드는 중…」), 측정 도구 받기(aria-busy), 문맥 되찾기 안내.
 * 가짜 해석 워커(client.open)·가짜 fetch·가짜 올리기(setDoc — 큰 모형은 묶음을 프레임마다)로 진행 알림을 차례로 보내 setBusy마다 aria-valuenow·단계 글·덮개를 적는다.
 * ① 같은 열기 안에서 뒤로 간 횟수 0(전에는 큰 모형 올리기가 해석 98%에서 0%로), ② 끝: 큰 모형은 100% 뒤 숨김, 작은 모형은 99%에서 문서가 보이는 같은 차례에 숨김
 * (「문서가 보이는 것이 다 됨」 — NC 339 판단 꼴)·첫 문서는 3D 보기 코어를 받는 동안 모름 꼴(504차 — 전에는 99%에 머묾), ③ 길이를 모르는 단계(받기·최근 문서·공유·예제)는
 * aria-valuenow 없음·% 없음(전에는 1% 고정), ④ 같은 값 다시 쓰기 0(실제로 바뀐 속성·글만 — 전에는 알림마다 aria-valuenow·너비·글을 다시 넣음),
 * ⑤ 단계 글 = 지금 단계(받은 뒤 「받는 중」 없음, 공유 창이 떠 있는 동안 「그림 만드는 중…」 없음 — 전에는 남음).
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝 시계는 공용 설정이 비운다(18·19번).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';

type CoreModule = typeof import('../../src/app/core');
type ProtocolModule = typeof import('../../src/app/protocol');
type Scene = ReturnType<typeof skpToScene>;

/** 가짜 해석 워커에 온 열기 요청 */
interface Open {
  progress: (fraction: number, stage: string) => void;
  resolve: (r: unknown) => void;
  reject: (e: Error) => void;
}
/** 시험에서 보는 앱 안쪽 */
interface Inner {
  doc: { name: string; scene: Scene } | null;
  els: { busy: HTMLElement; busyStage: HTMLElement; busyBar: HTMLElement; notice: HTMLElement };
  client: { open: (name: string, file: Blob, progress?: (fraction: number, stage: string) => void) => Promise<unknown>; cancel: () => void };
  recent: { take: (key: string) => Promise<Blob | null> };
  setBusy(name: unknown, fraction?: number, stage?: string): void;
  setDoc(d: { name: string; scene: Scene }, progress?: (done: number, total: number) => void): Promise<void>;
  ensureViewer(): Promise<boolean>;
  keepRecent(): Promise<void>;
  openFile(file: File): Promise<boolean>;
  openFirst(files: Iterable<File>): Promise<boolean>;
  openUrl(url: string): Promise<void>;
  openShared(key: string): Promise<void>;
}

/** setBusy 한 번 뒤의 덮개(값·단계 글·숨김·그때 문서) */
interface Step {
  call: string;
  now: string | null;
  text: string;
  hidden: boolean;
  t: number;
  doc: string | null;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const small = (): Scene => skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true });
/** 큰 모형으로 볼 장면(isBigScene — 나눠 올리기 길) */
const BIG = new WeakSet<object>();
/** 가짜 올리기의 묶음 수(프레임마다 하나) */
const BATCHES = 60;
/** 해석 워커가 보내는 진행(progress.ts를 지난 꼴 — 2021+ 꾸러미, 40 ms마다 같은 %로 반올림되는 알림 포함) */
const PARSE: [number, string][] = [
  [0.01, '그림 꺼내는 중'],
  [0.02, '파일 머리 읽는 중'],
  [0.05, '꾸러미(ZIP) 목록 읽는 중'],
  [0.1, '재질 읽는 중'],
  [0.2, 'model.dat 푸는 중'],
  [0.302, 'model.dat 푸는 중'],
  [0.304, 'model.dat 푸는 중'],
  [0.4, '모형 요소 읽는 중'],
  [0.52, '모형 요소 읽는 중'],
  [0.65, '면 삼각화·인스턴스 펼치는 중'],
  [0.8, '면 삼각화·인스턴스 펼치는 중'],
  [0.951, '면 삼각화·인스턴스 펼치는 중'],
  [0.97, '무늬 그림 손질하는 중'],
  [0.98, '화면으로 넘기는 중'],
];

const never = <T>(): Promise<T> => new Promise<T>(() => {});
const opens: Open[] = [];
/** 코어와 함께 받는 장면 카메라 조각(첫 문서 시험만 null — 아직 받는 중) */
let cam: unknown = {};
/** 가짜 받기의 몸통을 내주는 문(주소로 열기마다) */
let gate: (() => void) | null = null;
let a: Inner;
let watch: MutationObserver;
let steps: Step[] = [];
let same: string[] = [];
let prev: { now: string | null; width: string; text: string } = { now: null, width: '', text: '' };

const bar = (): HTMLElement => a.els.busyBar.parentElement!;
const look = (): { now: string | null; width: string; text: string } => ({ now: bar().getAttribute('aria-valuenow'), width: a.els.busyBar.style.width, text: a.els.busyStage.textContent ?? '' });
const file = (name: string): File => new File([new Uint8Array(64)], name);

/** setBusy 한 번 뒤: 덮개를 적고, 그 부름이 같은 값을 다시 넣었는지(실제로 바뀌지 않은 속성·글의 바뀜 기록) 센다 */
function took(call: string): void {
  const cur = look();
  for (const r of watch.takeRecords()) {
    if (r.type === 'attributes' && r.target === bar() && r.attributeName === 'aria-valuenow' && prev.now === cur.now) same.push(`${call}: aria-valuenow ${cur.now}`);
    else if (r.type === 'attributes' && r.target === a.els.busyBar && r.attributeName === 'style' && prev.width === cur.width) same.push(`${call}: 너비 ${cur.width}`);
    else if (r.type === 'childList' && r.target === a.els.busyStage && prev.text === cur.text) same.push(`${call}: 단계 글 「${cur.text}」`);
  }
  prev = cur;
  steps.push({ call, now: cur.now, text: cur.text, hidden: a.els.busy.hidden === true, t: Date.now(), doc: a.doc?.name ?? null });
}
function begin(): void {
  steps = [];
  same = [];
  watch.takeRecords();
  prev = look();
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

/** 한 열기의 기록 판정(①~⑤) — 어긴 것 글 */
function judge(job: string, s: Step[], end: '99' | '100' | null): string[] {
  const bad: string[] = [];
  const shown = s.filter((x) => !x.hidden);
  let hi = -1;
  const backs: string[] = [];
  for (const x of shown) {
    if (x.text !== x.call && !x.text.startsWith(`${x.call} · `)) bad.push(`${job} ⑤ 단계 글 「${x.text}」 ≠ 지금 단계 「${x.call}」`);
    if (x.now === null) {
      if (/%/.test(x.text)) bad.push(`${job} ③ 모름 꼴인데 % 글 「${x.text}」`);
      continue;
    }
    const v = Number(x.now);
    if (v < hi) backs.push(`${hi} → ${v}(「${x.text}」)`);
    hi = Math.max(hi, v);
    if (!x.text.endsWith(` · ${x.now}%`)) bad.push(`${job} 보이는 % 「${x.text}」 ≠ aria-valuenow ${x.now}`);
  }
  if (backs.length) bad.push(`${job} ① 뒤로 감 ${backs.length}번 — 처음 ${backs[0]}`);
  const hide = s.findIndex((x) => x.hidden);
  const last = shown.at(-1);
  if (hide < 0) bad.push(`${job} ② 덮개를 거두지 않음`);
  else {
    if (hide !== s.length - 1) bad.push(`${job} ② 거둔 뒤 다시 씀`);
    if (last?.now !== end) bad.push(`${job} ② 끝 값 ${last?.now}(「${last?.text}」) ≠ ${end}`);
    if (!s[hide]!.doc) bad.push(`${job} ② 문서를 보이기 전에 거둠`);
  }
  if (same.length) bad.push(`${job} ④ 같은 값 다시 씀 ${same.length}번 — ${same.slice(0, 3).join(' / ')}`);
  return bad;
}
/** 표 한 줄(시험 출력 — 보고용) */
const line = (job: string, s: Step[]): void => console.info(`진행353 | ${job} | ${s.map((x) => (x.hidden ? '숨김' : (x.now ?? '모름'))).join(' ')} | 다시 씀 ${same.length}`);

/** 열기 하나를 끝까지: 해석 요청을 받으면 진행을 차례로 보내고 장면으로 끝낸다 */
async function openOne(start: () => Promise<unknown>, scene: Scene): Promise<void> {
  const n = opens.length;
  const job = start();
  await until(() => opens.length > n, '해석 요청');
  const w = opens[n]!;
  for (const [f, stage] of PARSE) w.progress(f, stage);
  w.resolve({ scene, ms: 1 });
  await job;
}

beforeAll(async () => {
  vi.resetModules();
  // 504차: 장면 카메라 조각(코어와 함께 받음)은 시험이 쥔 값 — 있으면 코어를 이미 받은 셈, null이면 아직 받는 중(모름 꼴)
  vi.doMock('../../src/app/core', async (importOriginal) => ({
    ...(await importOriginal<CoreModule>()),
    get sceneCamera() {
      return cam;
    },
    loadViewerCore: never,
    loadMeasure: never,
    loadRelease: () => Promise.resolve(null),
  }));
  vi.doMock('../../src/app/protocol', async (importOriginal) => {
    const m = await importOriginal<ProtocolModule>();
    return { ...m, isBigScene: (d: Parameters<ProtocolModule['isBigScene']>[0]) => BIG.has(d.scene) || m.isBigScene(d) };
  });
  // 그림 틀 한 번(열기의 「화면에 올리는 중」 쉼) = 시계 0
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
  vi.stubGlobal('fetch', async (url: string) => {
    const known = String(url).includes('known');
    const body = new Promise<void>((r) => (gate = r));
    return {
      ok: true,
      status: 200,
      headers: new Headers(known ? { 'content-length': '64' } : {}),
      blob: async () => {
        await body;
        return new Blob([new Uint8Array(64)]);
      },
    } as unknown as Response;
  });
  const mod = await import('../../src/app/app');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new mod.SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  a.client.open = (_name, _file, progress) => new Promise((res, reject) => void opens.push({ progress: progress!, resolve: res, reject }));
  a.client.cancel = () => {};
  a.ensureViewer = async () => true;
  a.keepRecent = async () => {};
  // 올리기: 작은 모형은 한 번에, 큰 모형은 프레임마다 묶음 하나(코어 나눠 올리기 꼴)
  a.setDoc = (d, progress) => {
    a.doc = d;
    if (!BIG.has(d.scene)) return Promise.resolve();
    return (async () => {
      for (let n = 1; n <= BATCHES; n++) {
        await new Promise((r) => setTimeout(r, 0));
        progress?.(n, BATCHES);
      }
    })();
  };
  const orig = a.setBusy.bind(a);
  a.setBusy = (name, fraction, stage) => {
    orig(name, fraction, stage);
    took(name === null ? '숨김' : (stage ?? ''));
  };
  watch = new MutationObserver(() => {});
  watch.observe(a.els.busy, { subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true });
});
afterAll(() => {
  watch?.disconnect();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.doUnmock('../../src/app/core');
  vi.doUnmock('../../src/app/protocol');
});

describe('353차 (나) 실제 앱 — 여는 중 덮개', () => {
  it('파일 열기: 작은 모형(99%에서 문서와 함께 거둠)·큰 모형(해석 자리에서 100%까지 이어 올림)', async () => {
    const bad: string[] = [];
    begin();
    await openOne(() => a.openFile(file('small.skp')), small());
    line('작은 모형', steps);
    bad.push(...judge('작은 모형', steps, '99'));
    begin();
    const big = small();
    BIG.add(big);
    await openOne(() => a.openFile(file('big.skp')), big);
    line('큰 모형', steps);
    bad.push(...judge('큰 모형', steps, '100'));
    if (!steps.some((x) => x.text.startsWith(`화면에 올리는 중 · 묶음 ${BATCHES}/${BATCHES}`))) bad.push('큰 모형: 올리기 묶음 글이 끝까지 오지 않음');
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('주소로 열기(크기 앎·모름)·공유 받은 파일: 길이를 모르는 단계는 모름 꼴(aria-valuenow 없음·% 없음), 받은 뒤 「받는 중」이 남지 않음', async () => {
    const bad: string[] = [];
    for (const known of [true, false]) {
      const job = `주소(크기 ${known ? '앎' : '모름'})`;
      begin();
      gate = null;
      const n = opens.length;
      const opening = a.openUrl(`${location.origin}/opencad-skp/models/${known ? 'known' : 'unknown'}.skp`);
      await until(() => gate !== null, '받기 시작');
      const during = look();
      if (a.els.busy.hidden || during.now !== null || during.text !== '파일 받는 중') bad.push(`${job} ③ 받는 동안 aria-valuenow ${during.now} · 「${during.text}」`);
      gate!();
      await until(() => opens.length > n, '받은 뒤 해석 요청');
      const w = opens[n]!;
      for (const [f, stage] of PARSE) w.progress(f, stage);
      w.resolve({ scene: small(), ms: 1 });
      await opening;
      line(job, steps);
      bad.push(...judge(job, steps, '99'));
      const after = steps.findIndex((x) => x.call !== '파일 받는 중');
      if (steps.slice(after).some((x) => x.text.startsWith('파일 받는 중'))) bad.push(`${job} ⑤ 받은 뒤 「파일 받는 중」`);
    }
    // 공유 받은 큰 파일(최근 목록 밖 — 한 번 꺼내 엶): 꺼내는 동안 모름 꼴
    begin();
    let give: ((b: Blob) => void) | null = null;
    a.recent.take = () => new Promise<Blob>((r) => (give = r));
    const n = opens.length;
    const opening = a.openShared('shared:big.skp');
    await until(() => give !== null, '꺼내기 시작');
    const during = look();
    if (during.now !== null || during.text !== '파일 읽는 중') bad.push(`공유 받은 파일 ③ 꺼내는 동안 aria-valuenow ${during.now} · 「${during.text}」`);
    give!(new Blob([new Uint8Array(64)]));
    await until(() => opens.length > n, '꺼낸 뒤 해석 요청');
    const w = opens[n]!;
    for (const [f, stage] of PARSE) w.progress(f, stage);
    w.resolve({ scene: small(), ms: 1 });
    await opening;
    line('공유 받은 파일', steps);
    bad.push(...judge('공유 받은 파일', steps, '99'));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('여러 파일 놓기(둘·셋): 첫 파일 하나만 같은 진행으로 열고 안내', async () => {
    const bad: string[] = [];
    for (const count of [2, 3]) {
      const job = `여러 파일 ${count}`;
      begin();
      const n = opens.length;
      const files = Array.from({ length: count }, (_, i) => file(`m${count}-${i}.skp`));
      await openOne(() => a.openFirst(files), small());
      line(job, steps);
      bad.push(...judge(job, steps, '99'));
      if (opens.length !== n + 1) bad.push(`${job}: 해석 요청 ${opens.length - n}개`);
      const said = a.els.notice.hidden ? '' : (a.els.notice.textContent ?? '');
      if (!said.includes(`놓은 파일 ${count}개 가운데`)) bad.push(`${job}: 안내 「${said}」`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('다시 하기: 여는 중 같은 파일을 다시 열면 새 열기는 낮은 값에서 곧바로(앞 자리로 시작해 내려가지 않음)·앞 열기의 늦은 알림은 버림, 다 연 뒤 다시 열기도', async () => {
    const bad: string[] = [];
    begin();
    const n = opens.length;
    const first = a.openFile(file('again.skp'));
    const w1 = opens[n]!;
    w1.progress(0.3, '모형 요소 읽는 중');
    w1.progress(0.6, '모형 요소 읽는 중');
    const cut = steps.length;
    const second = a.openFile(file('again.skp'));
    const w2 = opens[n + 1]!;
    // 앞 열기의 늦은 알림(차례 번호로 버림)
    w1.progress(0.7, '모형 요소 읽는 중');
    w1.reject(new Error('cancelled'));
    await first;
    for (const [f, stage] of PARSE) w2.progress(f, stage);
    w2.resolve({ scene: small(), ms: 1 });
    await second;
    line('여는 중 다시 열기', steps);
    const startNew = steps[cut];
    if (!startNew || startNew.now === null || Number(startNew.now) > 1) bad.push(`여는 중 다시 열기: 새 열기가 ${startNew?.now}%로 시작(앞 60%)`);
    if (steps.some((x) => x.now === '70')) bad.push('여는 중 다시 열기: 앞 열기의 늦은 알림(70%)이 덮개에');
    bad.push(...judge('여는 중 다시 열기(새 열기)', steps.slice(cut), '99'));
    const old = judge('여는 중 다시 열기(앞 열기)', [...steps.slice(0, cut), { ...steps.at(-1)! }], '99').filter((x) => /①/.test(x));
    bad.push(...old);
    begin();
    await openOne(() => a.openFile(file('again.skp')), small());
    line('다 연 뒤 다시 열기', steps);
    if (steps[0]?.now === null || Number(steps[0]?.now) > 1) bad.push(`다 연 뒤 다시 열기: ${steps[0]?.now}%로 시작`);
    bad.push(...judge('다 연 뒤 다시 열기', steps, '99'));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('② 첫 문서: 3D 보기 코어를 받는 동안은 모름 꼴(「화면에 올리는 중」 — 504차, 전에는 99%에 머묾)이고 코어가 오면 문서와 함께 거둠 — 머묾 길이는 코어 받기 시간(가짜 시계)', async () => {
    const CORE_MS = 5_000;
    cam = null;
    // 가짜 시계는 Date만(그림 틀·올리기 쉼은 참 시계 0 ms) — 코어 약속은 시험이 쥐었다가 5,000 ms 뒤 푼다
    vi.useFakeTimers({ toFake: ['Date'] });
    let core: ((ok: boolean) => void) | null = null;
    let asked: () => void = () => {};
    const asking = new Promise<void>((r) => (asked = r));
    a.ensureViewer = () => {
      asked();
      return new Promise<boolean>((r) => (core = r));
    };
    try {
      begin();
      const n = opens.length;
      const job = a.openFile(file('first.skp'));
      const w = opens[n]!;
      for (const [f, stage] of PARSE) w.progress(f, stage);
      w.resolve({ scene: small(), ms: 1 });
      await asking;
      const at = steps.find((x) => x.text === '화면에 올리는 중');
      vi.advanceTimersByTime(CORE_MS);
      const mid = [!a.els.busy.hidden, look().now, look().text];
      core!(true);
      await job;
      const hide = steps.find((x) => x.hidden);
      const dwell = hide && at ? hide.t - at.t : -1;
      console.info(`진행353 | 첫 문서 모름 꼴 머묾 ${dwell} ms(가짜 시계 — 코어 받기 ${CORE_MS} ms)`);
      expect([mid, dwell, judge('첫 문서', steps, null)]).toEqual([[true, null, '화면에 올리는 중'], CORE_MS, []]);
    } finally {
      vi.useRealTimers();
      cam = {};
      a.ensureViewer = async () => true;
    }
  });

  it('③ 길이를 모르는 단계(받기·최근 문서·공유·예제)는 모름 꼴(-1)로 부른다 — app.ts setBusy 부름 표', () => {
    const app = readFileSync(resolve(__dirname, '../../src/app/app.ts'), 'utf8');
    const calls = [...app.matchAll(/this\.setBusy\((?:\{[^}]*\}|[\w.]+), (-?[\d.]+), '([^']+)'\)/g)].map((m) => `${m[2]} ${m[1]}`).sort();
    expect(calls).toEqual(['예제 모형 만드는 중 -1', '파일 받는 중 -1', '파일 읽는 중 -1', '파일 읽는 중 -1', '해석 준비 중 0.01'].sort());
  });
});

describe('353차 (나) 실제 앱 — 그림 저장 창', () => {
  it('⑤ 공유: 그리는 동안은 「그림 만드는 중…」, 공유 창이 떠 있는 동안은 상태 글이 비어 있음(그림은 다 됨)', async () => {
    const { ExportDialog } = await import('../../src/app/exporter');
    const nav = navigator as unknown as Record<string, unknown>;
    const status = (): string => document.querySelector('.ex-status')?.textContent ?? '';
    const sharing: string[] = [];
    const drawing: string[] = [];
    Object.defineProperty(nav, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(nav, 'share', { configurable: true, value: async () => void sharing.push(status()) });
    const getContext = HTMLCanvasElement.prototype.getContext;
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.getContext = (() => fake2d()) as unknown as typeof getContext;
    HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) {
      setTimeout(() => cb(new Blob([new Uint8Array(8)], { type: 'image/png' })), 0);
    } as typeof toBlob;
    vi.stubGlobal('createImageBitmap', async () => ({ width: 2, height: 2, close() {} }));
    const parent = document.body.appendChild(document.createElement('div'));
    try {
      const canvas = document.createElement('canvas');
      Object.defineProperty(canvas, 'clientWidth', { value: 320 });
      Object.defineProperty(canvas, 'clientHeight', { value: 200 });
      const viewer = {
        getCamera: () => ({}),
        canvas,
        toBlob: async () => {
          drawing.push(status());
          return new Blob([new Uint8Array(8)], { type: 'image/png' });
        },
        renderNow() {},
      };
      const tracked: string[] = [];
      const errors: unknown[] = [];
      const host = {
        docName: () => 'a.skp',
        context: () => ({ viewer, overlay: null, labels: null, base: 'light', restoreTheme() {} }),
        notify: (e: unknown) => void errors.push(e),
        track: (k: string) => void tracked.push(k),
      };
      const dlg = new ExportDialog(host as never, parent);
      dlg.open();
      const share = [...parent.querySelectorAll('button')].find((b) => b.textContent === '공유');
      share!.click();
      await until(() => tracked.length + errors.length > 0, '공유 끝');
      expect([drawing, sharing, tracked, errors, status()]).toEqual([['그림 만드는 중…'], [''], ['share'], [], '']);
      dlg.close();
    } finally {
      parent.remove();
      HTMLCanvasElement.prototype.getContext = getContext;
      HTMLCanvasElement.prototype.toBlob = toBlob;
      Reflect.deleteProperty(nav, 'canShare');
      Reflect.deleteProperty(nav, 'share');
    }
  });
});
