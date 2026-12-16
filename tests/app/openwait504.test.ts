// @vitest-environment jsdom
/**
 * 504차 — 490차 「남음」 목록의 셋을 근거로 셈:
 * (ㄱ) 351차 새 단축키 거리(F7·Ctrl+T·안내 두기 Ctrl): WAI-ARIA APG 「Developing a Keyboard Interface」의 피할 조합(보조 기술 — Caps Lock·Insert·Scroll Lock + 키,
 *     macOS Control+Option + 키 / 브라우저 — 주소 칸·알림 막대·새로 고침·책갈피와 방문 기록·찾기)에 앱 단축키 표가 하나도 들지 않고, 일부러 겹치는 F7에는 APG의
 *     「efficient, alternative path」가 있는지(문서 전·입력 칸의 F7은 브라우저 몫, 격자는 도구 막대 버튼으로도) 굳힌다 — 풀림(같음).
 *     Ctrl+T의 Esc 대안·실제 앱에서 막는 때·홑 Ctrl 탭은 reserved351이 지킨다.
 * (ㄴ) 352차 나무 노드 한도: SketchUp Outliner는 모든 인스턴스를 보이고(SketchUp 포럼 — 인스턴스 13만 모형), 사용자 원칙(2026-11-02)은 「파일 크기로 … 자르지 말 것」 —
 *     노드 5만에서 단계째 자르던 것을 50만으로(깨진 파일 보호 한도로만 남음 — 펼침 배치 한도 200만의 4분의 1). 360 × 160 겹 모형(57,960 노드)이 나무·패널 제목·찾기에 모두 오는지.
 * (ㄷ) 353차 첫 문서 99% 머묾·움직이는 모름 막대(실제 앱 — SkpViewerApp.mount, 가짜 해석 워커·가짜 코어 받기): Apple HIG Progress indicators
 *     (「Keep progress indicators moving」·「Showing 90 percent completion in five seconds and the last 10 percent in 5 minutes …」·모름 꼴은 움직이는 그림)대로
 *     3D 보기 코어를 아직 받는 중이면 99%가 아니라 모름 꼴(aria-valuenow 없음), 받은 뒤는 전처럼 이어지고, 모름 꼴 막대는 움직임 줄이기가 아닐 때만 오간다
 *     (WCAG 2.2.2 Note 4 — 불러오는 동안의 움직임은 essential).
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 가짜를 되돌린다(18·19번).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { keyAction } from '../../src/app/keys';
import { Panel, loadPanelTabs, type PanelHost } from '../../src/app/panel';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { searchTree } from '../../src/app/search';
import { SHORTCUTS } from '../../src/app/shortcuts';
import { skpToScene } from '../../src/index';
import { MAX_TREE_NODES } from '../../src/scene';
import { IDENTITY13, edge, entities, face, instance, modelDat, skpFile, vertex } from '../build';

type CoreModule = typeof import('../../src/app/core');
type ProtocolModule = typeof import('../../src/app/protocol');
type Scene = ReturnType<typeof skpToScene>;

// ───────────────────────── (ㄱ) 단축키 ─────────────────────────

/** APG가 피하라고 적은 브라우저 기능의 대표 키(기능 이름은 APG 그대로) */
const APG_BROWSER: Record<string, string[]> = {
  'Address or location bar': ['Ctrl+L', '⌘+L', 'Alt+D', 'F6'],
  'Notification bar': ['Alt+N'],
  'Page refresh': ['Ctrl+R', '⌘+R', 'F5', 'Ctrl+F5'],
  'Bookmark and history functions': ['Ctrl+D', '⌘+D', 'Ctrl+H', '⌘+Y', 'Alt+←', 'Alt+→', '⌘+[', '⌘+]', 'Ctrl+Shift+O', '⌘+Shift+O'],
  'Find functions': ['Ctrl+F', '⌘+F', 'Ctrl+G', '⌘+G', 'F3'],
};
/** APG가 피하라고 적은 보조 기술 조합 */
const APG_AT = /^(Caps ?Lock|Insert|Scroll ?Lock)\+|^Ctrl\+(Option|Alt)\b/;

describe('504차 (ㄱ) 단축키 — APG가 피하라는 조합 0, 일부러 겹치는 F7에는 다른 길', () => {
  const chips = SHORTCUTS.flatMap((g) => g.items.flatMap((i) => i.keys));
  it('앱 단축키 표에 APG 보조 기술 조합·브라우저 기능 키 0(대조: 표에 F7·Ctrl+T·Ctrl이 있음)', () => {
    expect(['F7', 'Ctrl+T', 'Ctrl'].filter((k) => !chips.includes(k)), '시험 틀: 표를 읽지 못함').toEqual([]);
    const bad = chips.flatMap((k) => [...(APG_AT.test(k) ? [`${k} — 보조 기술`] : []), ...Object.entries(APG_BROWSER).flatMap(([f, keys]) => (keys.includes(k) ? [`${k} — ${f}`] : []))]);
    expect(bad).toEqual([]);
  });
  it('F7: 문서를 연 동안만 격자 — 문서 전(처음 화면)·입력 칸에서는 브라우저 몫(캐럿 탐색을 켤 길)', () => {
    expect([keyAction({ key: 'F7', hasDoc: true }), keyAction({ key: 'F7', hasDoc: false }), keyAction({ key: 'F7', hasDoc: true, editable: true })]).toEqual([{ kind: 'grid' }, null, null]);
  });
});

// ───────────────────────── (ㄴ) 나무 노드 한도 ─────────────────────────

/** 모형 ⊃ 동 360 ⊃ 방 160씩(세모 하나) — 나무 노드 360 + 57,600 */
const TOP = 360;
const INNER = 160;
const ids = (n: number): number[] => Array.from({ length: n }, (_, i) => 1000 + i);
function wideFile(): Uint8Array {
  const tri = {
    vertices: [vertex(1, 0, 0, 0), vertex(2, 1, 0, 0), vertex(3, 0, 1, 0)],
    edges: [edge(4, 1, 2), edge(5, 2, 3), edge(6, 3, 1)],
    faces: [face(7, [0, 0, 1, 0], [[[4, false], [5, false], [6, false]]])],
  };
  return skpFile(
    modelDat({
      definitions: [
        { name: 'Tower', entities: entities(50, { components: ids(INNER).map((i) => instance(i, 60, IDENTITY13)) }) },
        { name: 'Room', entities: entities(60, tri) },
      ],
      root: entities(undefined, { components: ids(TOP).map((i) => instance(i, 50, IDENTITY13)) }),
    }),
  );
}

describe('504차 (ㄴ) 구성 나무 — 인스턴스가 5만 개를 넘어도 모든 단계가 목록에 든다(SketchUp Outliner)', () => {
  it(`인스턴스 ${TOP + TOP * INNER}개 모형: 나무 노드 수·패널 제목·안내·찾기`, async () => {
    const all = TOP + TOP * INNER;
    const bytes = wideFile();
    const scene = skpToScene(bytes, { name: 'wide.skp', outline: true });
    const d = createDoc('wide.skp', bytes.length, { scene, ms: 1 });
    const t = d.tree!;
    expect([t.count, t.listedDepth, t.unlisted, t.runsDropped], `나무 한도 ${MAX_TREE_NODES}`).toEqual([all, 2, false, false]);
    expect(searchTree(t, 'room', Infinity).total).toBe(TOP * INNER);
    await loadPanelTabs();
    const noop = (): void => {};
    const host = new Proxy({ isolated: false, measureHint: null, measureLogList: [], measuring: false, view: null } as Record<string, unknown>, { get: (o, k) => (k in o ? o[k as string] : noop) });
    const p = new Panel(host as unknown as PanelHost);
    document.body.append(p.el);
    try {
      p.el.hidden = false;
      d.panelTab = 'outline';
      p.show(d);
      const text = p.el.textContent ?? '';
      expect(text).toContain(`그룹·컴포넌트 ${all.toLocaleString('ko-KR')}개`);
      expect(text).not.toContain('노드가 많아');
    } finally {
      p.el.remove();
    }
  });
});

// ───────────────────────── (ㄷ) 첫 문서의 기다림 ─────────────────────────

/** 가짜 해석 워커에 온 열기 요청 */
interface Open {
  progress: (fraction: number, stage: string) => void;
  resolve: (r: unknown) => void;
}
/** 시험에서 보는 앱 안쪽 */
interface Inner {
  doc: { name: string; scene: Scene } | null;
  els: { busy: HTMLElement; busyStage: HTMLElement; busyBar: HTMLElement; notice: HTMLElement };
  client: { open: (name: string, file: Blob, progress?: (fraction: number, stage: string) => void) => Promise<unknown>; cancel: () => void };
  setBusy(name: unknown, fraction?: number, stage?: string): void;
  setDoc(d: { name: string; scene: Scene }, progress?: (done: number, total: number) => void): Promise<void>;
  ensureViewer(again?: () => unknown): Promise<boolean>;
  keepRecent(): Promise<void>;
  openFile(file: File): Promise<boolean>;
}

const STAGE = '화면에 올리는 중';
const small = (): Scene => skpToScene(sampleSkpBytes(undefined, (s) => s), { name: SAMPLE_NAME, outline: true });

async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

describe('504차 (ㄷ) 첫 문서 — 3D 보기 코어를 받는 동안 모름 꼴(실제 앱)', () => {
  /** 큰 모형으로 볼 장면(isBigScene — 나눠 올리기 길) */
  const big = new WeakSet<object>();
  const opens: Open[] = [];
  /** 코어와 함께 받는 장면 카메라 조각(받기 전 null) */
  let cam: unknown = null;
  let coreFails: ((e: Error) => void)[] = [];
  let a: Inner;
  let steps: { now: string | null; text: string; hidden: boolean }[] = [];

  beforeAll(async () => {
    vi.resetModules();
    vi.doMock('../../src/app/core', async (importOriginal) => ({
      ...(await importOriginal<CoreModule>()),
      get sceneCamera() {
        return cam;
      },
      loadViewerCore: () => new Promise((_, reject) => void coreFails.push(reject)),
      loadMeasure: () => new Promise(() => {}),
      loadRelease: () => Promise.resolve(null),
    }));
    vi.doMock('../../src/app/protocol', async (importOriginal) => {
      const m = await importOriginal<ProtocolModule>();
      return { ...m, isBigScene: (d: Parameters<ProtocolModule['isBigScene']>[0]) => big.has(d.scene) || m.isBigScene(d) };
    });
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
    const mod = await import('../../src/app/app');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new mod.SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    a.client.open = (_name, _file, progress) => new Promise((res) => void opens.push({ progress: progress!, resolve: res }));
    a.client.cancel = () => {};
    a.keepRecent = async () => {};
    const orig = a.setBusy.bind(a);
    a.setBusy = (name, fraction, stage) => {
      orig(name, fraction, stage);
      steps.push({ now: a.els.busyBar.parentElement!.getAttribute('aria-valuenow'), text: a.els.busyStage.textContent ?? '', hidden: a.els.busy.hidden === true });
    };
  });
  afterAll(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
    vi.doUnmock('../../src/app/core');
    vi.doUnmock('../../src/app/protocol');
  });

  /** 해석을 98%까지 하고 끝내 「화면에 올리는 중」까지 — 열기가 끝나는 약속은 객체에 담아(받는 동안 끝나지 않음) */
  async function toUpload(name: string, scene: Scene): Promise<{ done: Promise<boolean> }> {
    steps = [];
    coreFails = [];
    const n = opens.length;
    const done = a.openFile(new File([new Uint8Array(64)], name));
    await until(() => opens.length > n, '해석 요청');
    opens[n]!.progress(0.98, '화면으로 넘기는 중');
    opens[n]!.resolve({ scene, ms: 1 });
    await until(() => (a.els.busyStage.textContent ?? '').startsWith(STAGE), '올리기 단계');
    return { done };
  }
  const uploading = (): (string | null)[][] => steps.filter((s) => !s.hidden && s.text.startsWith(STAGE)).map((s) => [s.now, s.text]);

  it('코어를 아직 받는 중: 「화면에 올리는 중」은 % 없이 모름 꼴 — 받지 못하면 덮개를 거두고 알림', async () => {
    cam = null;
    const { done } = await toUpload('first.skp', small());
    expect(uploading()).toEqual([[null, STAGE]]);
    expect(a.els.busy.hidden).toBe(false);
    await until(() => coreFails.length >= 2, '뷰어가 코어를 기다림');
    for (const f of coreFails) f(new Error('offline'));
    expect(await done).toBe(false);
    expect([a.els.busy.hidden, a.els.notice.hidden, a.doc]).toEqual([true, false, null]);
  });

  it('대조 — 코어를 이미 받았으면 전처럼 99%에서 문서와 함께 거둔다', async () => {
    cam = {};
    a.ensureViewer = async () => true;
    a.setDoc = async (d) => void (a.doc = d);
    const { done } = await toUpload('second.skp', small());
    expect(uploading()).toEqual([['99', `${STAGE} · 99%`]]);
    expect(await done).toBe(true);
    expect(a.els.busy.hidden).toBe(true);
  });

  it('큰 모형: 코어를 받는 동안 모름 꼴, 받은 뒤 올리기는 해석이 닿은 98%부터 100%까지(뒤로 가지 않음)', async () => {
    cam = null;
    let core: (ok: boolean) => void = () => {};
    a.ensureViewer = () => new Promise((r) => (core = r));
    a.setDoc = async (d, progress) => {
      a.doc = d;
      for (let n = 1; n <= 4; n++) progress?.(n, 4);
    };
    const scene = small();
    big.add(scene);
    const { done } = await toUpload('big.skp', scene);
    await until(() => steps.length > 0, '단계');
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    core(true);
    expect(await done).toBe(true);
    const got = uploading().map(([now]) => now);
    expect(got[0]).toBeNull();
    const nums = got.slice(1).map(Number);
    expect(nums.length, '올리기 묶음').toBe(4);
    expect(nums.every((v, i) => v >= (i ? nums[i - 1]! : 98)), nums.join(' ')).toBe(true);
    expect(nums.at(-1)).toBe(100);
  });

  it('모름 꼴 막대는 오간다 — 움직임 줄이기를 켜지 않았을 때만(styles.css), % 막대에는 걸리지 않음', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const block = /@media \(prefers-reduced-motion: no-preference\) \{\n([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(block).toMatch(/\.bar:not\(\[aria-valuenow\]\) i \{[^}]*animation: bar-slide [^;]*infinite/);
    expect(block).toMatch(/@keyframes bar-slide \{[\s\S]*transform: translateX\(/);
    expect(css.split('bar-slide').length - 1, 'bar-slide는 그 묶음 안에만(이름·쓰는 자리)').toBe(2);
    // 고르개가 실제 진행 막대의 두 꼴을 가르는지(모름 — aria-valuenow 없음 / % — 있음)
    const sel = '.bar:not([aria-valuenow]) i';
    a.setBusy('x.skp', -1, '파일 받는 중');
    expect(a.els.busyBar.matches(sel)).toBe(true);
    a.setBusy('x.skp', 0.5, '모형 요소 읽는 중');
    expect(a.els.busyBar.matches(sel)).toBe(false);
    a.setBusy(null);
  });
});
