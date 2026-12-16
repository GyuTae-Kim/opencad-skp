// @vitest-environment jsdom
/**
 * 309차: 움직임 줄이기 설정 견딤 감사 — 전정 장애·멀미가 있는 사용자는 OS에서 「동작 줄이기」(prefers-reduced-motion: reduce)를 켠다(WCAG 2.3.3·2.2.2).
 * (가) CSS 전환·애니메이션(끌어 놓기 칸·진척 막대·가르개·나무 화살표·조이스틱 손잡이)이 줄이기에서 멈추는지 — styles.css를 글로 읽어
 *     전환·애니메이션을 고른 선언마다 움직임 줄이기 블록(맨 위 단계 `*, ::before, ::after { transition: none !important; animation: none !important }`)에 덮이는지 표로 본다
 *     (!important 전환·다른 가상 요소·줄이기 블록 안 움직임·scroll-behavior: smooth·@keyframes가 있으면 어김 — 504차부터 여는 중 모름 꼴 막대 bar-slide만 둠:
 *     줄이기를 켜지 않은 묶음(no-preference) 안에만 있고 줄이기 블록의 animation: none에도 덮인다),
 * (나) 스크립트 움직임(장면 탭·장면 재생·전체 보기·표준 뷰 카메라, 굴려 보이기)이 줄이기를 보는지 — 앱은 뷰어를 animate 'auto'로 만들고 카메라를 코어 flyTo로 옮기며
 *     animate 인자를 덮지 않는다(소스 글 표 + 실제 앱에서 그림 틀을 돌리지 않아도 부른 그때 끝 자리, 그림 틀 고리 0, scrollIntoView에 smooth 0),
 * (다) 연 채 OS 설정을 바꾸면(matchMedia change) 바로 따르는지 — 끄면 다시 움직이고 옮기는 중 켜면 그 자리에서 끝 자리, 줄이기 질의 듣개는 코어 하나(앱 0 — 문서를 다시 열어도),
 * (라) 스스로 되풀이하는 것(장면 재생)은 사용자가 켜고 ■ 단추·장면 고름으로 멈춘다(setInterval 0),
 * (마) 줄이기를 끈 사용자는 움직임 그대로(전환 규칙은 블록 밖에 그대로, 끄면 장면 탭이 그림 틀 고리로 옮긴다).
 * 판정 표: .runtime/r309/progress.md(움직임 16갈래 — 어긴 것 0, 고친 것 0). 실제 앱(가짜 WebGL2·가짜 그림 틀·가짜 matchMedia — theme297 꼴).
 * 파일 끝에 이 파일이 건 시계를 모두 끄고(공용 규칙 18번 — 19번 공용 설정과 함께) matchMedia·그림 틀·scrollIntoView·getContext를 되돌린다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');
const APP_DIR = join(ROOT, 'src/app');
const REDUCE = '(prefers-reduced-motion: reduce)';

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── 소스 글: CSS ─────────────────────────

interface Decl {
  line: number;
  sel: string;
  media: string;
  prop: string;
  value: string;
}

/** 스타일시트 선언(주석은 같은 길이 빈칸 — 줄 번호 그대로). media: 둘러싼 @ 묶음(@media·@supports·@keyframes) 글 */
function cssDecls(src: string): Decl[] {
  const s = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const lineAt = (i: number): number => s.slice(0, i).split('\n').length;
  const out: Decl[] = [];
  const stack: string[] = [];
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '{') {
      const pre = s.slice(start, i).trim().replace(/\s+/g, ' ');
      if (pre.startsWith('@') && !/^@(font-face|page)\b/.test(pre)) {
        stack.push(pre);
        start = i + 1;
        continue;
      }
      const end = s.indexOf('}', i);
      const body = s.slice(i + 1, end);
      for (const m of body.matchAll(/([\w-]+)\s*:\s*([^;]+)/g))
        out.push({ line: lineAt(i + 1 + m.index!), sel: pre, media: stack.join(' '), prop: m[1]!.toLowerCase(), value: m[2]!.trim().replace(/\s+/g, ' ') });
      i = end;
      start = end + 1;
    } else if (ch === '}') {
      stack.pop();
      start = i + 1;
    } else if (ch === ';' && s.slice(start, i).trim().startsWith('@')) start = i + 1;
  }
  return out;
}

const REDUCE_MEDIA = `@media ${REDUCE}`;
const NO_PREFERENCE = '(prefers-reduced-motion: no-preference)';
/** 따로 본 키프레임: 504차 여는 중 모름 꼴 막대(불러오는 동안만 — WCAG 2.2.2 Note 4 essential, Apple HIG 「Keep progress indicators moving」) */
const LOOKED = ['bar-slide'];
/** 움직이는 선언: 전환·애니메이션(none·길이 0 뺌) */
const moving = (d: Decl): boolean => /^(transition|animation)(-|$)/.test(d.prop) && !/^none\b/i.test(d.value) && !/^0m?s(\s*!important)?$/.test(d.value);

/** 스타일시트 움직임 감사: 고른 전환·애니메이션 수와 어긴 것(줄이기 블록이 없거나 덮지 못함) 전체 */
function auditCss(src: string, file: string): { rows: string[]; bad: string[] } {
  const c = checker();
  const decls = cssDecls(src);
  const universal = decls.filter((d) => d.media === REDUCE_MEDIA && ['*', '::before', '::after'].every((s) => d.sel.split(',').map((x) => x.trim()).includes(s)));
  const off = (p: string): boolean => universal.some((d) => d.prop === p && /^none !important$/.test(d.value));
  c.see(`줄이기 블록(맨 위 단계 ${REDUCE_MEDIA} — *, ::before, ::after) transition: none !important`, off('transition'));
  c.see(`줄이기 블록 animation: none !important`, off('animation'));
  const nested = [...new Set(decls.filter((d) => d.media.includes(REDUCE) && d.media !== REDUCE_MEDIA).map((d) => d.media))];
  c.see(`줄이기 블록이 다른 묶음 안에 듦: ${nested.join(' | ')}`, !nested.length);
  // 고른 전환·애니메이션 표(자리·선택자·선언 → 덮이는지)
  const rows: string[] = [];
  for (const d of decls.filter(moving)) {
    const why: string[] = [];
    if (/!important/.test(d.value)) why.push('!important — 줄이기 블록보다 앞섬');
    if (d.media.includes(REDUCE)) why.push('줄이기 블록 안에서 움직임');
    const pseudo = [...d.sel.matchAll(/::([\w-]+)/g)].map((m) => m[1]!).filter((p) => p !== 'before' && p !== 'after');
    if (pseudo.length) why.push(`줄이기 블록이 덮지 않는 가상 요소 ::${pseudo.join(', ::')}`);
    const at = `${file}:${d.line} ${d.sel}${d.media ? ` (${d.media})` : ''} { ${d.prop}: ${d.value} }`;
    rows.push(at);
    c.see(`${at} — ${why.join(' · ')}`, !why.length);
  }
  // 덮지 못하는 움직임: scroll-behavior: smooth(전환·애니메이션 밖), @keyframes(animation이 끄지만 있으면 따로 보기 — 504차: 본 것은 LOOKED 하나)
  for (const d of decls.filter((x) => x.prop === 'scroll-behavior' && /smooth/.test(x.value))) c.see(`${file}:${d.line} ${d.sel} { scroll-behavior: ${d.value} } — 줄이기 블록이 덮지 않는 부드러운 굴림`, false);
  const frames = [...src.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]!).filter((f) => !LOOKED.includes(f));
  // 본 키프레임을 쓰는 선언은 줄이기를 켜지 않은 묶음 안에만
  for (const d of decls.filter((x) => moving(x) && LOOKED.some((f) => x.value.includes(f)))) c.see(`${file}:${d.line} ${d.sel} { ${d.prop}: ${d.value} } — ${NO_PREFERENCE} 밖`, d.media === `@media ${NO_PREFERENCE}`);
  c.see(`@keyframes ${frames.join(', ')} — 줄이기 블록 animation: none이 끄는지 따로 보기`, frames.length === 0);
  return { rows, bad: c.bad };
}

describe('309차 소스 글: styles.css 전환·애니메이션이 움직임 줄이기 블록에 모두 덮인다 (가)(마)', () => {
  it('맨 위 단계 줄이기 블록이 `*, ::before, ::after`의 전환·애니메이션을 !important로 끄고, 고른 전환마다 덮인다 — 블록 밖 규칙은 그대로(줄이기를 끈 사용자)', () => {
    const { rows, bad } = auditCss(readFileSync(join(APP_DIR, 'styles.css'), 'utf8'), 'styles.css');
    expect(rows.length, '시험 틀: 고른 전환이 하나도 없음(파서가 규칙을 읽지 못함)').toBeGreaterThan(0);
    expect(bad, `어긴 것 ${bad.length} / 고른 전환 ${rows.length}`).toEqual([]);
  });
  it('판정기가 어김을 잡는다(고칠 것이 없는 차수의 재발 막기 — 어긴 꼴 다섯을 넣은 글은 다섯 모두 어김)', () => {
    const broken = [
      '.a { transition: opacity 0.2s !important; }',
      '.b::marker { transition: color 1s; }',
      `@media ${REDUCE} { .c { transition: transform 1s; } }`,
      'html { scroll-behavior: smooth; }',
      '@keyframes spin { to { transform: rotate(1turn); } }',
      '.ok { transition: none; animation: none; }',
      `@media (min-width: 1px) { @media ${REDUCE} { *, ::before, ::after { transition: none !important; animation: none !important; } } }`,
    ].join('\n');
    const { rows, bad } = auditCss(broken, 'broken.css');
    expect(rows, '고른 전환(none 뺌)').toHaveLength(3);
    const want = [
      /^줄이기 블록\(맨 위 단계 .* transition: none !important$/,
      /^줄이기 블록 animation: none !important$/,
      /^줄이기 블록이 다른 묶음 안에 듦: @media \(min-width: 1px\)/,
      /^broken\.css:1 \.a \{ transition: opacity 0\.2s !important \} — !important/,
      /^broken\.css:2 \.b::marker .* 가상 요소 ::marker$/,
      /^broken\.css:3 \.c \(@media \(prefers-reduced-motion: reduce\)\) .* 줄이기 블록 안에서 움직임$/,
      /^broken\.css:4 html \{ scroll-behavior: smooth \}/,
      /^@keyframes spin — /,
    ];
    expect(bad.length === want.length && want.every((re, i) => re.test(bad[i]!)), bad.join('\n')).toBe(true);
  });
});

// ───────────────────────── 소스 글: 스크립트 ─────────────────────────

const tsFiles = readdirSync(APP_DIR)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => ({ f, lines: readFileSync(join(APP_DIR, f), 'utf8').split('\n') }));
/** 주석이 아닌 줄에서 꼴이 걸린 자리(파일:줄 글) */
function sites(re: RegExp): string[] {
  const out: string[] = [];
  for (const { f, lines } of tsFiles)
    lines.forEach((l, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(l)) return;
      re.lastIndex = 0;
      if (re.test(l)) out.push(`${f}:${i + 1} ${l.trim().slice(0, 120)}`);
    });
  return out;
}

describe('309차 소스 글: 스크립트 움직임은 코어 움직임 설정을 따르고 덮지 않는다 (나)(다)(라)', () => {
  it('부드러운 굴림·Web Animations·인라인 전환·스스로 되풀이하는 시계·앱 제 줄이기 질의·코어 설정 덮기 0, 카메라 길은 animate 인자를 넘기지 않거나 false만', () => {
    const c = checker();
    const none: [string, RegExp][] = [
      ["scrollIntoView·scrollTo의 behavior 'smooth'", /behavior\s*:\s*['"]smooth['"]/],
      ['CSS scroll-behavior를 스크립트로', /scroll-?behavior/i],
      ['Web Animations element.animate(', /\.animate\(/],
      ['인라인 style 전환·애니메이션', /style\.(transition|animation)\b|setProperty\(\s*['"](transition|animation)/],
      ['스스로 되풀이하는 시계 setInterval(2.2.2)', /\bsetInterval\(/],
      ['코어 움직임 설정을 앱이 바꿈 setAnimate(', /\.setAnimate\(/],
      ['animate: true(줄이기를 무시하는 설정)', /\banimate\s*:\s*true\b/],
      ['앱 제 움직임 줄이기 질의(코어 animate \'auto\'가 듣는다 — 새 듣개 0)', /prefers-reduced-motion/],
    ];
    for (const [what, re] of none) for (const s of sites(re)) c.see(`${what}: ${s}`, false);
    // 뷰어는 animate 'auto'로(코어가 줄이기 선호와 그 바뀜을 따른다)
    const app = readFileSync(join(APP_DIR, 'app.ts'), 'utf8');
    const at = app.indexOf('new Viewer3d(');
    c.see("app.ts new Viewer3d 선택에 animate: 'auto'", at > 0 && /animate: 'auto',/.test(app.slice(at, app.indexOf('});', at))));
    // 카메라 길: flyTo 둘째 인자는 undefined(코어 설정), fit·setView·zoomToRect는 인자 없음·false만(true는 줄이기를 무시)
    for (const s of sites(/\.flyTo\(/)) {
      const m = /\.flyTo\(([^,()]+(?:\([^()]*\))?[^,()]*),\s*([^,()]+)/.exec(s);
      c.see(`flyTo animate 인자 ${m?.[2] ?? '(없음)'}: ${s}`, !m || m[2]!.trim() === 'undefined');
    }
    for (const s of sites(/\.(fit|zoomToRect)\(/)) {
      const m = /\.(fit|zoomToRect)\(([^()]*)\)/.exec(s);
      const args = (m?.[2] ?? '').split(',').map((x) => x.trim());
      // fit(animate?) · zoomToRect(x0, y0, x1, y1, animate?)
      const flag = m?.[1] === 'zoomToRect' ? (args[4] ?? '') : args[0]!;
      c.see(`${m?.[1] ?? '?'} animate 인자 「${flag}」(없음·false만): ${s}`, flag === '' || flag === 'false');
    }
    for (const s of sites(/\.setView\(/)) {
      const args = /\.setView\(([^()]*)\)/.exec(s)?.[1]?.split(',') ?? [];
      c.see(`setView 둘째 인자 「${args[1]?.trim() ?? ''}」: ${s}`, args.length < 2 || args[1]!.trim() === 'false');
    }
    // 앱 카메라 옮기기(장면 전환·이전·다음 보기·맞춰 보기)는 animateCamera 하나 — 그 안은 코어 flyTo 한 줄(앱 그림 틀 고리 0)
    const body = app.slice(app.indexOf('private animateCamera('), app.indexOf('/** 카메라가 바뀔 때'));
    c.see('animateCamera 안 v.flyTo(to, undefined, { duration: ms })', /v\.flyTo\(to, undefined, \{ duration: ms \}\)/.test(body));
    c.see('animateCamera 안 앱 그림 틀(requestAnimationFrame) 0', !/requestAnimationFrame/.test(body));
    c.see(`시험 틀: animateCamera 부르는 곳 ${sites(/this\.animateCamera\(/).length}(장면·이전·다음·맞춤 셋 — 다섯 넘게 있어야)`, sites(/this\.animateCamera\(/).length >= 5);
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

// ───────────────────────── 실제 앱: 시스템 설정 흉내 ─────────────────────────

/** 운영 체제 「동작 줄이기」(넓은 마우스 화면 — 다른 질의는 맞지 않음) */
const sys = { reduce: true };
const evalQuery = (q: string): boolean => /prefers-reduced-motion:\s*reduce/.test(q) && sys.reduce;

type MqlListener = (e: { matches: boolean; media: string }) => void;
const mqls: FakeMql[] = [];
class FakeMql {
  onchange: MqlListener | null = null;
  private readonly fns = new Set<MqlListener>();
  private last: boolean;
  constructor(readonly media: string) {
    this.last = evalQuery(media);
    mqls.push(this);
  }
  get matches(): boolean {
    return evalQuery(this.media);
  }
  get size(): number {
    return this.fns.size + (this.onchange ? 1 : 0);
  }
  addEventListener(t: string, f: MqlListener): void {
    if (t === 'change') this.fns.add(f);
  }
  removeEventListener(t: string, f: MqlListener): void {
    if (t === 'change') this.fns.delete(f);
  }
  addListener(f: MqlListener): void {
    this.fns.add(f);
  }
  removeListener(f: MqlListener): void {
    this.fns.delete(f);
  }
  dispatchEvent(): boolean {
    return true;
  }
  update(): void {
    const m = this.matches;
    if (m === this.last) return;
    this.last = m;
    const e = { matches: m, media: this.media };
    for (const f of [...this.fns]) f(e);
    this.onchange?.(e);
  }
}
/** OS 「동작 줄이기」를 바꾼다(맞음이 바뀐 미디어 질의마다 change) */
function setReduce(on: boolean): void {
  sys.reduce = on;
  for (const m of [...mqls]) m.update();
}
/** 줄이기 질의의 change 듣개 수(그 질의 목록 모두) */
const reduceListeners = (): number => mqls.filter((m) => /prefers-reduced-motion/.test(m.media)).reduce((n, m) => n + m.size, 0);

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(던진 것은 모아 끝에 본다) */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
let frameAsks = 0;
const frameErrors: unknown[] = [];
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due)
    try {
      cb(t);
    } catch (e) {
      frameErrors.push(e);
    }
}
/** 걸린 그림 틀을 다 돌린다(그림 틀이 다음 틀을 걸면 그것도 — 열 번까지, 시계 기다림 아님). 돌린 뒤 남은 틀 수 */
function drain(): number {
  for (let i = 0; i < 10 && frames.size; i++) frame();
  return frames.size;
}
/** 마이크로 작업만 비운다(약속 사슬 — 공용 13번 예외 꼴) */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}
/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Cam {
  target: number[];
  yaw: number;
  pitch: number;
  distance: number;
}
interface Viewer {
  canvas: HTMLCanvasElement;
  getCamera(): Cam;
  flyTo(c: Cam, animate?: boolean, o?: { duration?: number }): Promise<boolean>;
  readonly animate: boolean;
  readonly animateSetting: unknown;
  dispose(): void;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: Viewer | null;
  measureTool: { dispose(): void } | null;
  sliding: boolean;
  flying: boolean;
  els: { sceneTabs: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setView(v: string): void;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
/** scrollIntoView 부름(요소·선택) */
const scrolls: { el: string; opts: unknown }[] = [];
let a: Inner;

const named = (el: Element): string => `${el.localName}.${(el as HTMLElement).className}`;
const wrap = (x: number): number => Math.atan2(Math.sin(x), Math.cos(x));
/** 두 카메라가 같은 자리(표적·거리는 상대 1e-6, 각은 2π 둘레) */
const near = (p: Cam, q: Cam): boolean =>
  [0, 1, 2].every((k) => Math.abs(p.target[k]! - q.target[k]!) <= 1e-6 * Math.max(1, Math.abs(q.target[k]!))) &&
  Math.abs(p.distance - q.distance) <= 1e-6 * Math.max(1, q.distance) &&
  Math.abs(wrap(p.yaw - q.yaw)) < 1e-6 &&
  Math.abs(wrap(p.pitch - q.pitch)) < 1e-6;
const camText = (q: Cam): string => JSON.stringify([...q.target, q.yaw, q.pitch, q.distance].map((n) => Number(n.toFixed(4))));

/** 앱이 코어 flyTo에 넘긴 것(끝 자리·animate 인자·선택)과 끝 알림 */
interface Flight {
  to: Cam;
  animate: unknown;
  args: number;
  opts: { duration?: number } | undefined;
  done: boolean | null;
}
const flights: Flight[] = [];
const sceneTab = (i: number): HTMLButtonElement | null => a.els.sceneTabs.querySelector<HTMLButtonElement>(`.scene-tab[data-page="${i}"]`);
const playBtn = (): HTMLButtonElement | null => a.els.sceneTabs.querySelector<HTMLButtonElement>('.scene-play');

/** 장면 탭을 눌러 그 장면의 카메라 옮김(앱이 부른 flyTo) — 부름이 없으면 null */
function pressScene(i: number): Flight | null {
  const n = flights.length;
  sceneTab(i)?.click();
  return flights[n] ?? null;
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께 — 겹쳐도 둘 다 같은 시계를 비움)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — hiddentab286이 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [
    import('../../src/app/measure'),
    import('../../src/app/dimmarks'),
    import('../../src/app/release'),
    import('../../src/app/attrview'),
    import('../../src/app/exporter'),
    import('../../src/app/shortcuts'),
    import('../../src/app/picklist'),
  ])
    await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 「동작 줄이기」를 켠 채 연다(코어 animate 'auto'가 처음 값을 읽는다)
  sys.reduce = true;
  vi.stubGlobal('matchMedia', (q: string) => new FakeMql(q));
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frameAsks++;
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
  const ownSIV = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
  Element.prototype.scrollIntoView = function (this: Element, opts?: boolean | ScrollIntoViewOptions) {
    scrolls.push({ el: named(this), opts });
  };
  undo.push(() => (ownSIV ? Object.defineProperty(Element.prototype, 'scrollIntoView', ownSIV) : Reflect.deleteProperty(Element.prototype, 'scrollIntoView')));
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  undo.push(() => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onError);
  });
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  const v = a.viewer!;
  Object.defineProperty(v.canvas, 'clientWidth', { configurable: true, get: () => 1024 });
  Object.defineProperty(v.canvas, 'clientHeight', { configurable: true, get: () => 668 });
  // 앱이 코어 flyTo에 넘긴 것을 적는다(부름은 그대로 코어로)
  const real = v.flyTo.bind(v);
  const spy = vi.spyOn(v, 'flyTo').mockImplementation((...args: Parameters<Viewer['flyTo']>) => {
    const [to, animate, opts] = args;
    const rec: Flight = { to: { ...to, target: [...to.target] }, animate, args: args.length, opts, done: null };
    flights.push(rec);
    const p = real(...args);
    void p.then((ok) => (rec.done = ok));
    return p;
  });
  undo.push(() => spy.mockRestore());
  await a.setDoc(sampleDoc());
  drain();
  await settle();
  drain();
});
afterAll(() => {
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: matchMedia·그림 틀·ResizeObserver 가짜를 되돌린다
  vi.unstubAllGlobals();
  frames.clear();
  mqls.length = 0;
  sys.reduce = true;
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

describe('309차 실제 앱 — 움직임 줄이기를 켜면 카메라·굴림이 바로, 연 채 바꿔도 바로 따른다', () => {
  it('(나) 줄이기 켬: 장면 탭마다 부른 그때 끝 자리(그림 틀을 돌리지 않아도)·코어 설정을 덮지 않음·그림 틀 고리 0, 전체 보기·표준 뷰도 바로, 굴려 보이기에 smooth 0', async () => {
    const c = checker();
    const errs = uncaught.length;
    const v = a.viewer!;
    const d = a.doc!;
    c.see(`시험 틀: 예제 모형 장면 ${d.pages.length}(둘 넘게)`, d.pages.length > 1);
    c.see(`코어 움직임 설정 ${String(v.animateSetting)}('auto'여야 — 줄이기 선호를 코어가 따름)`, v.animateSetting === 'auto');
    c.see(`줄이기 켬에서 코어 animate ${String(v.animate)}(false여야)`, v.animate === false);
    scrolls.length = 0;
    for (const i of [...d.pages.keys()].reverse()) {
      const f = pressScene(i);
      if (!f) {
        c.see(`장면 ${i}: 카메라 옮김 부름 없음(시험 틀)`, false);
        continue;
      }
      c.see(`장면 ${i}: flyTo animate 인자 ${String(f.animate)}(undefined — 코어 설정을 따름)`, f.animate === undefined && f.args === 3);
      c.see(`장면 ${i}: 부른 그때 끝 자리가 아님 — 지금 ${camText(v.getCamera())} · 끝 ${camText(f.to)}`, near(v.getCamera(), f.to));
      await flush();
      c.see(`장면 ${i}: 그림 틀 없이 끝 알림 ${String(f.done)}(true여야)·옮기는 중 ${a.flying}`, f.done === true && !a.flying);
      const asks = frameAsks;
      const left = drain();
      c.see(`장면 ${i}: 그림 틀을 돌린 뒤 남은 틀 ${left}(0이어야 — 움직임 고리 없음, 그사이 건 틀 ${frameAsks - asks})`, left === 0);
      c.see(`장면 ${i}: 그림 틀을 돌린 뒤에도 끝 자리`, near(v.getCamera(), f.to));
    }
    c.see(`시험 틀: 장면 탭 굴려 보이기 부름 ${scrolls.length}`, scrolls.length > 0);
    for (const s of scrolls) c.see(`scrollIntoView ${s.el} ${JSON.stringify(s.opts)} — behavior smooth`, !(typeof s.opts === 'object' && (s.opts as ScrollIntoViewOptions)?.behavior === 'smooth'));
    // 전체 보기(F 단추 — 인자 없음 = 코어 지금 값)·표준 뷰(setView): 부른 그때 옮기고 그림 틀을 돌려도 더 움직이지 않음
    // (전체 보기는 가까운 장면 카메라에서 — 표준 뷰 뒤면 이미 전체라 옮길 곳이 없다)
    const fitBtn = document.querySelector<HTMLButtonElement>('button[aria-label="전체 보기 (F)"]');
    c.see('시험 틀: 전체 보기 단추', !!fitBtn);
    pressScene(1);
    await flush();
    drain();
    const steps: [string, () => void][] = [
      ['전체 보기 단추', () => fitBtn?.click()],
      ['표준 뷰 위', () => a.setView('top')],
      ['표준 뷰 앞', () => a.setView('front')],
    ];
    for (const [what, run] of steps) {
      const before = camText(v.getCamera());
      run();
      const now = camText(v.getCamera());
      c.see(`${what}: 부른 그때 옮기지 않음(${before})`, now !== before);
      const left = drain();
      c.see(`${what}: 그림 틀을 돌린 뒤 남은 틀 ${left}·더 움직임 ${now} → ${camText(v.getCamera())}`, left === 0 && camText(v.getCamera()) === now);
    }
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(라) 장면 재생: 사용자가 ▶로 켜고 ■ 단추·장면 고름으로 멈춘다 — 줄이기면 넘길 때마다 카메라 바로', async () => {
    const c = checker();
    const errs = uncaught.length;
    const v = a.viewer!;
    pressScene(0);
    await flush();
    drain();
    c.see('시험 틀: 재생 단추', !!playBtn());
    c.see(`처음에는 재생하지 않음(스스로 시작 0) — sliding ${a.sliding}`, !a.sliding && playBtn()?.getAttribute('aria-pressed') === 'false');
    let n = flights.length;
    playBtn()?.click();
    const f = flights[n];
    c.see(`▶: 재생 켬(aria-pressed ${playBtn()?.getAttribute('aria-pressed')})`, a.sliding && playBtn()?.getAttribute('aria-pressed') === 'true');
    c.see(`▶: 다음 장면 카메라를 부른 그때 끝 자리(animate 인자 ${String(f?.animate)})`, !!f && f.animate === undefined && near(v.getCamera(), f.to));
    playBtn()?.click();
    c.see(`■: 재생 멈춤(aria-pressed ${playBtn()?.getAttribute('aria-pressed')})`, !a.sliding && playBtn()?.getAttribute('aria-pressed') === 'false');
    playBtn()?.click();
    c.see('▶ 다시: 재생 켬', a.sliding);
    n = flights.length;
    const g = pressScene(0);
    c.see('장면 고름: 재생 멈춤', !a.sliding && playBtn()?.getAttribute('aria-pressed') === 'false');
    c.see(`장면 고름: 고른 장면 카메라 바로(부름 ${flights.length - n})`, !!g && near(v.getCamera(), g.to));
    await flush();
    drain();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(다)(마) 연 채 OS 설정을 끄면 장면 탭이 다시 움직이고(그림 틀 고리), 옮기는 중 켜면 그 자리에서 끝 자리 — 줄이기 질의 듣개는 코어 하나(문서를 다시 열어도)', async () => {
    const c = checker();
    const errs = uncaught.length;
    const v = a.viewer!;
    const d = a.doc!;
    c.see(`줄이기 질의 듣개 ${reduceListeners()}(코어 하나 — 앱 0)`, reduceListeners() === 1);
    // 끔(줄이기를 끈 사용자 — 움직임 그대로)
    setReduce(false);
    c.see(`끔: 코어 animate ${String(v.animate)}(true여야)`, v.animate === true);
    const from = d.page ?? 0;
    const to = (from + 1) % d.pages.length;
    const start = camText(v.getCamera());
    const f = pressScene(to);
    if (!f) c.see('끔: 장면 카메라 옮김 부름 없음(시험 틀)', false);
    else {
      c.see(`끔: 부른 그때는 시작 자리(움직임이 남음 — 지금 ${camText(v.getCamera())}·시작 ${start})`, camText(v.getCamera()) === start && !near(v.getCamera(), f.to));
      c.see(`끔: 전환 길이 ${f.opts?.duration} ms(0보다 커야 — 장면 전환 시간)`, (f.opts?.duration ?? 0) > 0);
      frame();
      c.see(`끔: 한 틀 뒤에도 옮기는 중(남은 틀 ${frames.size}·옮기는 중 ${a.flying} — 그림 틀 고리)`, frames.size > 0 && a.flying);
      // 옮기는 중 켬: 코어가 그 자리에서 끝 자리로 마친다
      setReduce(true);
      c.see(`옮기는 중 켬: 코어 animate ${String(v.animate)}(false)`, v.animate === false);
      c.see(`옮기는 중 켬: 그 자리에서 끝 자리(지금 ${camText(v.getCamera())}·끝 ${camText(f.to)})`, near(v.getCamera(), f.to));
      drain();
      await flush();
      c.see(`옮기는 중 켬: 끝 알림 ${String(f.done)}·옮기는 중 ${a.flying}`, f.done === true && !a.flying);
      c.see(`옮기는 중 켬: 그림 틀을 돌린 뒤 남은 틀 ${frames.size}`, drain() === 0);
    }
    // 다시 끄고 켬 — 듣개는 그대로 하나, 바뀔 때마다 따름
    setReduce(false);
    c.see('다시 끔: 코어 animate true', v.animate === true);
    setReduce(true);
    c.see('다시 켬: 코어 animate false', v.animate === false);
    // 문서를 다시 열어도 듣개 그대로 하나(뷰어 그대로 — 새로 듣지 않음)
    await a.setDoc(sampleDoc());
    drain();
    await settle();
    drain();
    c.see(`문서 다시 열기 뒤 줄이기 질의 듣개 ${reduceListeners()}(하나)`, reduceListeners() === 1);
    const g = pressScene(1);
    c.see('문서 다시 열기 뒤 켬: 장면 카메라 바로', !!g && g.animate === undefined && near(v.getCamera(), g.to));
    await flush();
    drain();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });
});
