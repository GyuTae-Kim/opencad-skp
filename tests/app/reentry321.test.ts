// @vitest-environment jsdom
/**
 * 321차: (A) 중복 입력(WCAG 3.3.7) — 같은 흐름(한 문서를 보는 동안) 안에서 앞서 넣거나 고른 값(단면 위치·시야각·구성 찾기 글·그림 저장 설정·숨긴 태그와 개체·
 *   고른 것·펼친 나무 줄·걷기 설정·측정 결과와 기록·받지 않은 측정값 글)이 패널 탭 바꿈·패널 접고 펴기·언어 바꿈·장면을 바꿨다 돌아오기 뒤에도 남는지,
 *   장면이 기억하는 것(숨긴 태그·카메라 — SketchUp 장면 속성)만 장면 몫으로 바뀌는지, 받지 않은 글도 Enter로 그대로 넣는지, 새 문서는 그 문서 몫만 비우는지
 *   (.runtime/r321/progress.md 표 A). 실제 앱(가짜 WebGL2 — wcag22new280 꼴), 기다림은 조건과 마감 시간(공용 규칙 13번), 이 파일이 건 시계는 파일 끝에 끈다(18번).
 *   언어 바꿈은 앱이 듣는 languagechange(번역층은 입력 칸을 옮기지 않는다 — i18n.ts SKIP의 input·textarea, 소스 글로 함께 봄).
 * (B) ⓪ 뒤에서 도는 lighthouse 설치(휴대폰 검사·main 배포 기준 보고서)가 네트워크에서 멈춰도 기다림 단계 10분을 다 쓰지 않는다 — 한 번마다 시간 끊기·한 번 다시,
 *   둘 다 실패하면 끝 코드(124 = 시간 끊김)를 audit.rc에 남겨 기다림 단계가 실패로 알린다(NC 307차 꼴 — NC #351 실행 47129596732). 워크플로 글을 읽고, 그 셸 줄을
 *   가짜 timeout으로 돌린다(결과는 이 시험이 만든 임시 폴더 안 파일 — 공용 규칙 26번, 파일 끝에 지움).
 */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

// ───────────────────────── (B) ⓪ 뒤 lighthouse 설치 ─────────────────────────

/**
 * 321차 셈(.runtime/r321 — gh run view --json jobs 단계 시작 → audit.rc 시각): 최근 설치 열 번 가운데 가장 긴 것(초).
 * 휴대폰 검사 47134741419·47127752379·47123370114·47118018267·47109916930 — 7.4~12.8초,
 * main 배포 기준 보고서 47135026846·47129249328·47123819984·47118295703·47110133193 — 6.3~44.1초(같은 명령)
 */
const LONGEST_INSTALL = 44.1;
const FILES = ['.github/workflows/mobile-validation.yml', '.github/workflows/deploy.yml'];
const PREFIX = 'npm install --prefix "$RUNNER_TEMP/mobile-audit"';
/** 뒤 설치 줄(run: | 몸통 10칸) — 홑따옴표 안 셸 */
const BG_LINE = /^ {10}nohup sh -c '([^']*)' > "\$RUNNER_TEMP\/bg\/audit\.log" 2>&1 &$/gm;
const SHAPE =
  /^for n in 1 2; do timeout -k 5 (\d+) npm install --prefix "\$RUNNER_TEMP\/mobile-audit" --no-package-lock --no-audit --no-fund lighthouse@[\d.]+; rc=\$\?; \[ "\$rc" = 0 \] && break; echo "install attempt \$n: exit \$rc \(124 = timed out after (\d+) s\)"; done; echo \$rc > "\$RUNNER_TEMP\/bg\/audit\.rc"$/;

/** 그 워크플로의 뒤 설치 셸(하나가 아니면 빈 글) */
function installScript(text: string): string {
  const all = [...text.matchAll(BG_LINE)].map((m) => m[1]!).filter((s) => s.includes(PREFIX));
  return all.length === 1 ? all[0]! : '';
}

describe('321차 (B) ⓪ 뒤 lighthouse 설치 — 한 번마다 시간 끊기·한 번 다시, 끝 코드를 audit.rc에(NC #351 재발 막기)', () => {
  it('두 워크플로 모두: for n in 1 2 · timeout -k 5 N(최근 가장 긴 설치 × 3 이상 · 5초 단위 · 두 번 + 끊김 여유가 기다림 단계 한도 안) · 끝 코드를 audit.rc에 · 머리 근거', () => {
    const bad: string[] = [];
    const limits = new Set<number>();
    for (const f of FILES) {
      const text = read(f);
      if (text.split(PREFIX).length - 1 !== 1) bad.push(`${f}: 뒤 설치 줄 ${text.split(PREFIX).length - 1}개(하나여야)`);
      const s = installScript(text);
      const m = SHAPE.exec(s);
      if (!m) {
        bad.push(`${f}: 뒤 설치 줄 꼴이 다름 — 「${s || '찾지 못함'}」`);
        continue;
      }
      const n = Number(m[1]);
      limits.add(n);
      if (Number(m[2]) !== n) bad.push(`${f}: 끊는 초 ${n}와 알림 글의 초 ${m[2]}가 다름`);
      if (n < 3 * LONGEST_INSTALL) bad.push(`${f}: 끊는 초 ${n} < 최근 가장 긴 설치 ${LONGEST_INSTALL}초 × 3`);
      if (n % 5) bad.push(`${f}: 끊는 초 ${n}이 5초 단위가 아님`);
      const wait = /- name: Wait for mobile audit tools[^\n]*\n(?: {8}[^\n]*\n)*? {8}timeout-minutes: (\d+)\n/.exec(text);
      const wm = Number(wait?.[1] ?? 0);
      if (!wm || 2 * (n + 5) >= wm * 60) bad.push(`${f}: 두 번 × (${n} + 5)초가 기다림 단계 한도 ${wm}분 안이 아님`);
      if (!text.includes('[ "$(cat "$RUNNER_TEMP/bg/fonts.rc")" = 0 ] && [ "$(cat "$RUNNER_TEMP/bg/audit.rc")" = 0 ]')) bad.push(`${f}: 기다림 단계가 audit.rc 0을 보지 않음`);
      if (!text.includes('NC #351 실행 47129596732')) bad.push(`${f}: 머리 주석에 근거(NC #351 실행 47129596732) 없음`);
    }
    if (limits.size > 1) bad.push(`두 워크플로의 끊는 초가 다름(${[...limits].join('·')})`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('셸: 처음에 되면 한 번, 첫 번이 끊기면(124) 다시 해 0, 두 번 모두 끊기면 124를 audit.rc에 — 실패한 번마다 까닭 줄(가짜 timeout)', () => {
    const bad: string[] = [];
    const dir = mkdtempSync(join(tmpdir(), 'reentry321-'));
    try {
      const bin = join(dir, 'bin');
      mkdirSync(bin);
      // 가짜 timeout: 받은 인자를 적고 FAKE_CODES의 n번째 끝 코드로 끝난다(npm은 부르지 않는다)
      const fake = join(bin, 'timeout');
      writeFileSync(fake, ['#!/bin/sh', 'echo "$*" >> "$RUNNER_TEMP/timeout-calls"', `n=$(grep -c '' "$RUNNER_TEMP/timeout-calls")`, 'set -- $FAKE_CODES', 'shift $((n - 1))', 'exit "$1"', ''].join('\n'));
      chmodSync(fake, 0o755);
      let k = 0;
      for (const f of FILES) {
        const script = installScript(read(f));
        const n = SHAPE.exec(script)?.[1];
        if (!script || !n) {
          bad.push(`${f}: 뒤 설치 줄을 찾지 못함`);
          continue;
        }
        const run = (codes: string): { out: string; code: number | null; rc: string; calls: string[] } => {
          const rt = join(dir, `run-${++k}`);
          mkdirSync(join(rt, 'bg'), { recursive: true });
          const r = spawnSync('sh', ['-c', script], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH ?? ''}`, RUNNER_TEMP: rt, FAKE_CODES: codes } });
          const rcFile = join(rt, 'bg', 'audit.rc');
          const callFile = join(rt, 'timeout-calls');
          return {
            out: `${r.stdout}${r.stderr}`,
            code: r.status,
            rc: existsSync(rcFile) ? readFileSync(rcFile, 'utf8').trim() : '없음',
            calls: existsSync(callFile) ? readFileSync(callFile, 'utf8').trim().split('\n') : [],
          };
        };
        const reason = (i: number, c: number): string => `install attempt ${i}: exit ${c} (124 = timed out after ${n} s)`;
        for (const [codes, rc, tries, lines] of [
          ['0 0', '0', 1, []],
          ['124 0', '0', 2, [reason(1, 124)]],
          ['124 124', '124', 2, [reason(1, 124), reason(2, 124)]],
          ['1 124', '124', 2, [reason(1, 1), reason(2, 124)]],
        ] as const) {
          const r = run(codes);
          const said = r.out.split('\n').filter((l) => l.startsWith('install attempt'));
          if (r.code !== 0 || r.rc !== rc || r.calls.length !== tries || said.join('|') !== lines.join('|'))
            bad.push(`${f} 끝 코드 ${codes}: 셸 끝 ${r.code} · audit.rc ${r.rc}(${rc}) · 부름 ${r.calls.length}(${tries}) · 까닭 「${said.join(' / ')}」`);
          const want = new RegExp(`^-k 5 ${n} npm install --prefix ${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/run-\\d+/mobile-audit --no-package-lock --no-audit --no-fund lighthouse@[\\d.]+$`);
          for (const c of r.calls) if (!want.test(c)) bad.push(`${f}: timeout 인자 「${c}」`);
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── (A) 중복 입력(WCAG 3.3.7) — 실제 앱 ─────────────────────────

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
}
/** 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
/** 조건이 설 때까지(마감 5초) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 시험에서 보는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: { fov: number; section: { axis: string | null; t: number; flip: boolean } | null; dispose(): void } | null;
  measureTool: { mode: string | null; dispose(): void } | null;
  exportDialog: { isOpen: boolean; close(): void; opts: { double: boolean; transparent: boolean; overlays: boolean } } | null;
  vcb: { input: HTMLInputElement; editing: boolean; shown: boolean; begin(first?: string): void; submit(): void };
  els: { secRange: HTMLInputElement };
  measureLogList: readonly unknown[];
  walkGravity: boolean;
  walkCollide: boolean;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  applyPage(i: number): number;
  setPanelOpen(on: boolean): void;
  setFov(deg: number): void;
  setWalkGravity(on: boolean): void;
  setWalkCollide(on: boolean): void;
  setExpanded(n: number, on: boolean): void;
  toggleMeasure(on: boolean): void;
  savePng(): void;
  onMeasure(m: unknown): void;
  submitValue(value: number, kind: string): string | null;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
const treeRows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#pbody [role="treeitem"][data-node]')];
const sorted = (s: Iterable<string | number>): string => [...s].map(String).sort().join(',');

describe('321차 (A) 중복 입력(WCAG 3.3.7) — 실제 앱: 패널 탭·패널 접고 펴기·언어·장면을 오가도 넣은 값이 남고, 새 문서는 그 문서 몫만 비운다', () => {
  let a: Inner;
  let root: HTMLElement;
  let lang0 = '';
  const undo: (() => void)[] = [];
  const uncaught: unknown[] = [];
  const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
  const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];

  beforeAll(async () => {
    // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
    for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter'), import('../../src/app/shortcuts')]) await m;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    // 넓은 화면·마우스(측정값 칸이 3D 보기 오른쪽 아래에 늘 보임)
    vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: false, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.set(++frameId, cb);
      return frameId;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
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
    // 그림 저장 상자의 2배 크기는 기기 화소 비율 2 밑에서만 있다(exportimage.ts exportSizes)
    const dpr = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => 1 });
    undo.push(() => (dpr ? Object.defineProperty(window, 'devicePixelRatio', dpr) : Reflect.deleteProperty(window, 'devicePixelRatio')));
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
    undo.push(() => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onError);
    });
    lang0 = document.documentElement.lang;
    history.replaceState(null, '', '/opencad-skp/');
    document.body.innerHTML = '';
    root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    await a.setDoc(sampleDoc());
    frame();
    await settle();
  });
  afterAll(() => {
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    document.documentElement.lang = lang0;
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    frames.clear();
    for (const s of spies.splice(0)) {
      for (const r of s.mock.results)
        if (r.type === 'return') {
          clearTimeout(r.value as ReturnType<typeof setTimeout>);
          clearInterval(r.value as ReturnType<typeof setInterval>);
        }
      s.mockRestore();
    }
  });

  const tab = async (k: string): Promise<void> => {
    const b = document.querySelector<HTMLButtonElement>(`#ptab-${k}`);
    expect(b, `패널 「${k}」 탭`).toBeTruthy();
    b!.click();
    await settle();
  };
  /** 칸마다 지금 값 한 줄(문서 상태와 보이는 칸) */
  const snap = (): Record<string, string> => {
    const d = a.doc!;
    const v = a.viewer!;
    const s = v.section;
    const o = a.exportDialog?.opts;
    const find = document.querySelector<HTMLInputElement>('#outline-search');
    const msg = document.getElementById(a.vcb.input.getAttribute('aria-describedby') ?? '');
    return {
      '단면 위치': s ? `${s.axis} ${s.t.toFixed(3)} ${s.flip ? '뒤집음' : '그대로'} · 칸 ${a.els.secRange.value}` : '끔',
      시야각: `${Math.round(v.fov)}°`,
      '구성 찾기 글': `${d.outlineQuery} · 칸 ${find ? find.value : '없음'}`,
      '그림 저장 설정': o ? `2배 ${o.double} · 투명 ${o.transparent} · 글 ${o.overlays}` : '없음',
      '숨긴 태그': sorted(d.hiddenTags),
      '숨긴 개체': sorted(d.hiddenNodes),
      '고른 것': JSON.stringify(d.selection),
      '펼친 나무 줄': sorted(d.expanded),
      '걷기 설정': `중력 ${a.walkGravity} · 부딪힘 ${a.walkCollide}`,
      측정: `결과 ${d.measure ? '있음' : '없음'} · 기록 ${a.measureLogList.length}`,
      '측정값 칸(받지 않은 글)': `「${a.vcb.input.value}」 · 입력 중 ${a.vcb.editing} · aria-invalid ${a.vcb.input.getAttribute('aria-invalid')} · 알림 ${msg ? !msg.hidden : '없음'}`,
    };
  };

  it('값을 넣고 → 패널 탭 바꿈·패널 접고 펴기·언어 바꿈·장면을 바꿨다 돌아오기 → 남는다(장면이 기억하는 태그·카메라만 장면 몫), 받지 않은 측정값 글은 오류 알림과 함께 남고 Enter로 그대로 넣는다', async () => {
    const bad: string[] = [];
    const d = a.doc!;
    expect(d.pages.length, '시험 틀: 예제 장면 둘 넘게').toBeGreaterThanOrEqual(2);
    // 단면 X·위치 30%
    document.querySelector<HTMLButtonElement>('button[aria-label="X축 단면"]')!.click();
    await settle();
    a.els.secRange.value = '300';
    a.els.secRange.dispatchEvent(new Event('input', { bubbles: true }));
    // 시야각 60°·걷기 설정(중력·부딪힘 끔 — 걷지 않는 동안 고른 값)
    a.setFov(60);
    a.setWalkGravity(false);
    a.setWalkCollide(false);
    // 그림 저장: 2배·배경 투명
    a.savePng();
    await until(() => !!a.exportDialog?.isOpen, '그림 저장 상자');
    const box = document.querySelector<HTMLElement>('.export-dialog')!;
    box.querySelectorAll<HTMLInputElement>('input[name="export-size"]')[1]!.click();
    box.querySelector<HTMLInputElement>('.ex-opt:not([hidden]) > input[type="checkbox"]')!.click();
    a.exportDialog!.close();
    await settle();
    // 줄자: 결과 하나(측정 기록 1)
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자');
    const { tapeResult } = await import('../../src/app/measure');
    a.onMeasure(tapeResult([0, 0, 0], [1000, 0, 0]));
    await settle();
    // 구성 탭: 펼치기·고르기·숨기기
    await tab('outline');
    const parent = treeRows().find((r) => r.getAttribute('aria-expanded') === 'false');
    expect(parent, '시험 틀: 펼칠 나무 줄').toBeTruthy();
    a.setExpanded(Number(parent!.dataset.node), true);
    await settle();
    treeRows()[0]!.click();
    await settle();
    const cb = treeRows()
      .map((r) => r.querySelector<HTMLInputElement>('input[type="checkbox"]:not(:disabled)'))
      .find((x) => !!x);
    expect(cb, '시험 틀: 숨길 수 있는 나무 줄').toBeTruthy();
    cb!.click();
    await settle();
    // 태그 탭: 태그 하나 숨기기
    await tab('tags');
    document.querySelector<HTMLInputElement>('input[data-tag]')!.click();
    await settle();
    // 구성 찾기 글
    await tab('outline');
    const find = document.querySelector<HTMLInputElement>('#outline-search')!;
    find.value = '벽';
    find.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    // 측정값 칸에 받지 않는 글 — 넣기 → 「길이를 읽지 못했습니다」(글은 칸에 남는다)
    expect(a.vcb.shown, '시험 틀: 넓은 화면 측정값 칸').toBe(true);
    a.vcb.begin('a');
    a.vcb.input.value = 'abc';
    a.vcb.input.dispatchEvent(new Event('input', { bubbles: true }));
    a.vcb.submit();
    await settle();
    const want = snap();
    const set: [string, boolean][] = [
      ['단면 위치', want['단면 위치'] === 'x 0.300 그대로 · 칸 300'],
      ['시야각', want['시야각'] === '60°'],
      ['구성 찾기 글', want['구성 찾기 글'] === '벽 · 칸 벽'],
      ['그림 저장 설정', want['그림 저장 설정'] === '2배 true · 투명 true · 글 true'],
      ['숨긴 태그', want['숨긴 태그'] !== ''],
      ['숨긴 개체', want['숨긴 개체'] !== ''],
      ['고른 것', want['고른 것'] !== 'null'],
      ['펼친 나무 줄', want['펼친 나무 줄'] !== ''],
      ['걷기 설정', want['걷기 설정'] === '중력 false · 부딪힘 false'],
      ['측정', want['측정'] === '결과 있음 · 기록 1'],
      ['측정값 칸(받지 않은 글)', want['측정값 칸(받지 않은 글)'] === '「abc」 · 입력 중 true · aria-invalid true · 알림 true'],
    ];
    for (const [k, ok] of set) if (!ok) bad.push(`시험 틀: ${k} 값이 서지 않음 — 「${want[k]}」`);
    /** 지금 값이 넣은 값 그대로인지(scene: 장면이 기억하는 칸 → 바란 값, null이면 장면 몫이라 견주지 않음) */
    const check = (what: string, scene: Record<string, string | null> = {}): void => {
      const now = snap();
      for (const k of Object.keys(want)) {
        const exp = k in scene ? scene[k] : want[k];
        if (exp !== null && now[k] !== exp) bad.push(`${what} — ${k}: 「${now[k]}」(바란 것 「${exp}」)`);
      }
    };
    // ① 패널 탭: 태그 → 정보 → 구성
    await tab('tags');
    await tab('info');
    await tab('outline');
    check('패널 탭을 갔다 옴');
    // ② 패널 접고 펴기(좁은 화면 아래 시트 닫고 다시 열기와 같은 setPanelOpen)
    a.setPanelOpen(false);
    await settle();
    a.setPanelOpen(true);
    await settle();
    check('패널을 접었다 폄');
    // ③ 언어 바꿈: 앱이 듣는 languagechange(패널 다시 그리기·상태 줄·장면 탭) — 영어로 갔다 한국어로
    for (const lang of ['en', 'ko']) {
      document.documentElement.lang = lang;
      root.dispatchEvent(new CustomEvent('languagechange', { detail: lang }));
      await settle();
    }
    check('언어를 바꿨다 돌아옴');
    // ④ 장면: 다른 장면으로 갔다 처음 장면으로 돌아옴. 돌아온 장면이 기억하는 것(SketchUp 장면 속성 — 태그 보이기·숨긴 형상·단면·카메라)만 그 장면 값
    const back = d.page ?? 0;
    const other = back === 1 ? 0 : 1;
    a.applyPage(other);
    frame();
    await settle();
    a.applyPage(back);
    frame();
    await settle();
    const page = d.pages[back]! as { hiddenTags?: string[]; hiddenNodes?: number[]; sectionPlanes?: unknown; camera?: unknown };
    const scene: Record<string, string | null> = {};
    if (page.hiddenTags) scene['숨긴 태그'] = sorted(page.hiddenTags.filter((t) => d.tags.some((x) => x.name === t)));
    if (page.hiddenNodes) scene['숨긴 개체'] = null;
    if (page.sectionPlanes || (d.pages[other] as { sectionPlanes?: unknown }).sectionPlanes) scene['단면 위치'] = null;
    if (page.camera) scene['시야각'] = null;
    check('장면을 바꿨다 돌아옴', scene);
    // (사) 지금 흐름 그대로: 받지 않은 글을 고쳐 Enter(넣기)로 넣는다
    const submit = vi.spyOn(a, 'submitValue').mockImplementation(() => null);
    try {
      a.vcb.input.value = '1200';
      a.vcb.input.dispatchEvent(new Event('input', { bubbles: true }));
      a.vcb.submit();
      if (submit.mock.calls.length !== 1 || submit.mock.calls[0]![1] !== 'length' || a.vcb.editing) bad.push(`고친 글 Enter → 넣기 ${submit.mock.calls.length}번·종류 ${submit.mock.calls[0]?.[1]}·입력 중 ${a.vcb.editing}(1·length·false여야)`);
    } finally {
      submit.mockRestore();
    }
    expect.soft(uncaught, '잡히지 않은 오류').toEqual([]);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('새 문서(다른 흐름)는 그 문서 몫(단면 기억·찾기 글·숨긴 개체·고른 것·펼친 줄·측정)을 비우고 앱 몫(그림 저장·걷기 설정)은 그대로 · 번역층은 입력 칸 글을 옮기지 않는다', async () => {
    const bad: string[] = [];
    const before = snap();
    await a.setDoc(sampleDoc());
    frame();
    await settle();
    const d = a.doc!;
    const now = snap();
    for (const k of ['그림 저장 설정', '걷기 설정']) if (now[k] !== before[k]) bad.push(`새 문서 — 앱 몫 ${k}: 「${now[k]}」(앞 「${before[k]}」)`);
    const cleared: [string, boolean][] = [
      ['단면 기억', !d.axisSections],
      ['구성 찾기 글', d.outlineQuery === ''],
      ['숨긴 개체', d.hiddenNodes.size === 0],
      ['고른 것', d.selection === null],
      ['펼친 나무 줄', d.expanded.size === 0],
      ['측정', !d.measure && a.measureLogList.length === 0],
    ];
    for (const [k, ok] of cleared) if (!ok) bad.push(`새 문서 — 그 문서 몫 ${k}이 남음: 「${now[k] ?? ''}」`);
    // 번역층(언어를 바꿀 때 글을 옮김)은 입력 칸·글 상자를 건너뛴다 — 친 글이 옮겨지지 않는다
    const skip = /^const SKIP = '([^']*)'/m.exec(read('src/app/i18n.ts'))?.[1] ?? '';
    for (const sel of ['textarea', 'input']) if (!skip.split(', ').includes(sel)) bad.push(`i18n.ts SKIP에 ${sel} 없음`);
    expect.soft(uncaught, '잡히지 않은 오류').toEqual([]);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });
});
