// @vitest-environment jsdom
/**
 * 453차: 여는 중 덮개의 진행 %가 아직 여는 중인데 「100%」가 되던 꼴(402차 남은 것 (3) — `app.ts` setBusy가 `Math.round(Math.min(1, fraction) * 100)`이라
 * 0.995 이상이면 반올림해 100). 다 열기 전(fraction < 1)은 99%에 머물고 끝(1)에서만 100%(보이는 글·aria-valuenow 둘 다).
 * 틀: progress353(가짜 해석 워커·가짜 올리기 — 큰 모형은 프레임마다 묶음 하나, 60묶음). 기다림은 조건과 마감 시간(공용 규칙 13번),
 * 파일 끝 시계는 공용 설정이 비운다(18·19번). 가짜 시계는 쓰지 않는다.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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
  els: { busy: HTMLElement; busyStage: HTMLElement; busyBar: HTMLElement };
  client: { open: (name: string, file: Blob, progress?: (fraction: number, stage: string) => void) => Promise<unknown>; cancel: () => void };
  setBusy(name: unknown, fraction?: number, stage?: string): void;
  setDoc(d: { name: string; scene: Scene }, progress?: (done: number, total: number) => void): Promise<void>;
  ensureViewer(): Promise<boolean>;
  keepRecent(): Promise<void>;
  openFile(file: File): Promise<boolean>;
}
/** setBusy 한 번 뒤의 덮개 */
interface Step {
  now: string | null;
  text: string;
  hidden: boolean;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const small = (): Scene => skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true });
/** 큰 모형으로 볼 장면(isBigScene — 나눠 올리기 길) */
const BIG = new WeakSet<object>();
/** 가짜 올리기의 묶음 수(프레임마다 하나 — progress353과 같은 입력) */
const BATCHES = 60;
/** 해석 워커가 보내는 진행(progress353과 같은 입력) */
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
let a: Inner;
let steps: Step[] = [];

const bar = (): HTMLElement => a.els.busyBar.parentElement!;
const look = (): Step => ({ now: bar().getAttribute('aria-valuenow'), text: a.els.busyStage.textContent ?? '', hidden: a.els.busy.hidden === true });

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

beforeAll(async () => {
  vi.resetModules();
  vi.doMock('../../src/app/core', async (importOriginal) => ({ ...(await importOriginal<CoreModule>()), loadViewerCore: never, loadMeasure: never, loadRelease: () => Promise.resolve(null) }));
  vi.doMock('../../src/app/protocol', async (importOriginal) => {
    const m = await importOriginal<ProtocolModule>();
    return { ...m, isBigScene: (d: Parameters<ProtocolModule['isBigScene']>[0]) => BIG.has(d.scene) || m.isBigScene(d) };
  });
  // 그림 틀 한 번(열기의 「화면에 올리는 중」 쉼) = 시계 0
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
  // fetch 대역은 두지 않는다: 이 시험은 파일 열기(openFile)만 부르고 주소로 열기(app.ts의 fetch 한 자리)는 부르지 않는다(network352 ④ 셈 15 그대로)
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
    steps.push(look());
  };
});
afterAll(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.doUnmock('../../src/app/core');
  vi.doUnmock('../../src/app/protocol');
});

describe('453차 여는 중 진행 % — 다 열기 전에는 100%가 아님', () => {
  it('큰 모형 열기: 올리기 묶음이 끝까지 오고, 마지막 묶음 전에는 100%가 보이지 않으며 끝은 100%', async () => {
    steps = [];
    const big = small();
    BIG.add(big);
    const n = opens.length;
    const job = a.openFile(new File([new Uint8Array(64)], 'big.skp'));
    await until(() => opens.length > n, '해석 요청');
    const w = opens[n]!;
    for (const [f, stage] of PARSE) w.progress(f, stage);
    w.resolve({ scene: big, ms: 1 });
    await job;
    const shown = steps.filter((x) => !x.hidden);
    const lastBatch = `화면에 올리는 중 · 묶음 ${BATCHES}/${BATCHES}`;
    // 입력이 실제로 만들어졌는지 먼저: 마지막 묶음 글이 덮개에 나옴
    expect(shown.some((x) => x.text.startsWith(lastBatch))).toBe(true);
    const early = shown.filter((x) => x.now === '100' && !x.text.startsWith(lastBatch));
    console.info(`진행453 | 큰 모형 | 보인 걸음 ${shown.length} | 마지막 묶음 전 100% ${early.length} | ${early.slice(0, 3).map((x) => x.text).join(' / ')}`);
    expect(early.map((x) => x.text)).toEqual([]);
    expect([shown.at(-1)?.now, steps.at(-1)?.hidden]).toEqual(['100', true]);
  });

  it('setBusy 바로 부름: 0.995~0.9999는 99%, 1 이상은 100%, 대조(0.5·0.994·−1)는 그대로', () => {
    const got = [0.5, 0.994, 0.995, 0.999, 0.9999, 1, 1.2, -1].map((f) => {
      a.setBusy('x.skp', f, '화면에 올리는 중');
      const s = look();
      return `${f} ${s.now} ${s.text}`;
    });
    a.setBusy(null);
    console.info(`진행453 | 바로 부름 | ${got.join(' / ')}`);
    expect(got).toEqual([
      '0.5 50 화면에 올리는 중 · 50%',
      '0.994 99 화면에 올리는 중 · 99%',
      '0.995 99 화면에 올리는 중 · 99%',
      '0.999 99 화면에 올리는 중 · 99%',
      '0.9999 99 화면에 올리는 중 · 99%',
      '1 100 화면에 올리는 중 · 100%',
      '1.2 100 화면에 올리는 중 · 100%',
      '-1 null 화면에 올리는 중',
    ]);
    expect(a.els.busy.hidden).toBe(true);
  });
});
