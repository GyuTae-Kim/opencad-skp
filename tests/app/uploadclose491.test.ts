// @vitest-environment jsdom
/**
 * 491차: 큰 모형을 화면에 나눠 올리는 동안의 「취소」(273차 결정 거리 — README 「그대로 둔 것」).
 * 그 단계는 앞 문서를 이미 내려(setDoc) 앞 상태로 돌아갈 수 없고 코어 나눠 올리기도 멈출 수 없어, 「취소」는 덮개만 걷고 새 문서가 마저 올라왔는데
 * 열린 문서가 최근 문서에 들지 않았다(열기를 버린 것으로 셈).
 * 근거: Microsoft Win32 진행 막대 지침 「Cancel button」 — 앞 상태로 돌아갈 때만 Cancel, 아니면 반쯤 한 일을 그대로 두는 Stop이고
 * 앞 상태로 돌아갈 수 없게 된 때 단추 글을 바꿀 수 있다; Apple HIG Progress indicators — 멈출 수 있을 때만 멈추게 한다.
 * 그래서 올리는 단계의 「취소」·Esc는 덮개만 걷고 열기를 끝까지(최근 문서에 듦), 단추 글은 그 단계에서 있는 원문 「닫기」.
 * 해석 단계의 「취소」는 그대로(앞 문서로 돌아감 — 대조).
 * 틀: openpct453(가짜 해석 워커·가짜 올리기 — 큰 모형은 묶음마다 시험이 문을 엶). 기다림은 조건과 마감 시간(공용 규칙 13번),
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
}
/** 시험에서 보는 앱 안쪽 */
interface Inner {
  doc: { name: string; scene: Scene } | null;
  els: { busy: HTMLElement };
  client: { open: (name: string, file: Blob, progress?: (fraction: number, stage: string) => void) => Promise<unknown>; cancel: () => void };
  setDoc(d: { name: string; scene: Scene }, progress?: (done: number, total: number) => void): Promise<void>;
  ensureViewer(): Promise<boolean>;
  keepRecent(): Promise<void>;
  openFile(file: File): Promise<boolean>;
}
/** 한 경우의 결과 */
interface Got {
  opened: boolean | undefined;
  recent: number;
  doc: string | null;
  hidden: boolean;
  reshown: boolean;
  label: string;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const small = (): Scene => skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true });
/** 큰 모형으로 볼 장면(isBigScene — 나눠 올리기 길) */
const BIG = new WeakSet<object>();
/** 가짜 올리기의 묶음 수 */
const BATCHES = 6;
const FIRST = 'first.skp';

/** 그만두는 단계·길과 기대 */
const CASES: { name: string; stage: 'upload' | 'parse'; how: 'button' | 'esc'; file: string; want: Got }[] = [
  {
    name: '올리는 단계 「취소」 단추 — 덮개만 걷고 연 것으로(최근 문서), 단추 글 「닫기」',
    stage: 'upload',
    how: 'button',
    file: 'big-a.skp',
    want: { opened: true, recent: 1, doc: 'big-a.skp', hidden: true, reshown: false, label: '닫기' },
  },
  {
    name: '올리는 단계 Esc — 단추와 같음',
    stage: 'upload',
    how: 'esc',
    file: 'big-b.skp',
    want: { opened: true, recent: 1, doc: 'big-b.skp', hidden: true, reshown: false, label: '닫기' },
  },
  {
    name: '(대조) 해석 단계 「취소」 단추 — 열기를 버리고 앞 문서 그대로, 단추 글 「취소」',
    stage: 'parse',
    how: 'button',
    file: 'big-c.skp',
    want: { opened: false, recent: 0, doc: 'big-b.skp', hidden: true, reshown: false, label: '취소' },
  },
];

const never = <T>(): Promise<T> => new Promise<T>(() => {});
const opens: Open[] = [];
/** 올리기 묶음마다 시험이 여는 문 */
const gates: (() => void)[] = [];
let recent = 0;
let a: Inner;

const cancelBtn = (): HTMLButtonElement => a.els.busy.querySelector<HTMLButtonElement>('.mini-btn')!;

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 올리기 묶음 k개를 보낸다 */
async function batches(k: number): Promise<void> {
  for (let i = 0; i < k; i++) {
    await until(() => gates.length > 0, '올리기 묶음');
    gates.shift()!();
  }
  await new Promise((r) => setTimeout(r, 0));
}

/** 그만두기(단추 또는 Esc — 앱 창 키) */
function stop(how: 'button' | 'esc'): void {
  if (how === 'button') cancelBtn().click();
  else document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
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
  // fetch 대역은 두지 않는다: 이 시험은 파일 열기(openFile)만 부르고 주소로 열기는 부르지 않는다
  const mod = await import('../../src/app/app');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new mod.SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  a.client.open = (_name, _file, progress) => new Promise((res) => void opens.push({ progress: progress!, resolve: res }));
  a.client.cancel = () => {};
  a.ensureViewer = async () => true;
  a.keepRecent = async () => {
    recent++;
  };
  // 올리기: 작은 모형은 한 번에, 큰 모형은 시험이 문을 열 때마다 묶음 하나(코어 나눠 올리기 꼴 — 문서는 곧바로 바뀜)
  a.setDoc = (d, progress) => {
    a.doc = d;
    if (!BIG.has(d.scene)) return Promise.resolve();
    return (async () => {
      for (let n = 1; n <= BATCHES; n++) {
        await new Promise<void>((r) => void gates.push(r));
        progress?.(n, BATCHES);
      }
    })();
  };
  // 앞 문서 하나(작은 모형)
  const n = opens.length;
  const job = a.openFile(new File([new Uint8Array(64)], FIRST));
  await until(() => opens.length > n, '앞 문서 해석 요청');
  opens[n]!.resolve({ scene: small(), ms: 1 });
  expect(await job).toBe(true);
  expect(a.doc?.name).toBe(FIRST);
});
afterAll(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.doUnmock('../../src/app/core');
  vi.doUnmock('../../src/app/protocol');
});

describe('491차 큰 모형을 나눠 올리는 동안의 「취소」', () => {
  it.each(CASES)('$name', async (c) => {
    recent = 0;
    const big = small();
    BIG.add(big);
    const n = opens.length;
    let opened: boolean | undefined;
    const job = a.openFile(new File([new Uint8Array(64)], c.file)).then((ok) => void (opened = ok));
    await until(() => opens.length > n, '해석 요청');
    const w = opens[n]!;
    w.progress(0.5, '모형 요소 읽는 중');
    let label = '';
    let reshown = false;
    if (c.stage === 'parse') {
      label = cancelBtn().textContent ?? '';
      stop(c.how);
      w.resolve({ scene: big, ms: 1 });
      await job;
    } else {
      w.resolve({ scene: big, ms: 1 });
      // 첫 묶음이 오면 문서는 이미 바뀌었다(앞 문서를 내림)
      await batches(1);
      expect(a.doc?.name, '올리는 단계 — 문서가 바뀜').toBe(c.file);
      expect(a.els.busy.hidden, '올리는 단계 — 덮개가 떠 있음').toBe(false);
      label = cancelBtn().textContent ?? '';
      stop(c.how);
      // 걷은 뒤 남은 묶음이 덮개를 다시 띄우지 않는다
      await batches(1);
      reshown = !a.els.busy.hidden;
      await batches(BATCHES - 2);
      await job;
    }
    const got: Got = { opened, recent, doc: a.doc?.name ?? null, hidden: a.els.busy.hidden === true, reshown, label };
    console.info(`올리기491 | ${c.stage}·${c.how} | ${JSON.stringify(got)}`);
    expect(got).toEqual(c.want);
  });
});
