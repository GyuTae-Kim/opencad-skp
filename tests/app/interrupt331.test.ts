// @vitest-environment jsdom
/**
 * 331차: (A) 끼어듦 감사(WCAG 2.2.4 끼어듦 — AAA라 어김이 아닌 판단 거리, NC 317·STEP 328차와 같은 주제). 화면 낭독기·주의력·인지 장애 사용자는 하던 일 가운데
 * 앱이 스스로 내는 말하기·알림·초점 이동이 끼어들면 하던 자리를 잃는다. 4.1.3 상태 메시지 표(247차 status247·291차 liveregion291)와 갈래가 다르다 —
 * 이 표는 「무엇이 띄우는지(사용자 동작 뒤·뒤에서 끝난 일·시계) · 얼마나 급한 꼴인지(alert·status·polite·초점 옮김·모달) · 끄거나 미루는 길」.
 * (가) 알림 자리 표(SPOTS)를 고정하고 실제 앱(가짜 WebGL2 — motion322 꼴)에서 붙어 있는 칸의 role·aria-live가 표와 같은지, assertive 0,
 * (나) 여는 중 진척 30번·장면 재생 3걸음·걷기·궤도 카메라 바뀜 30번 동안 읽힐 알림 수(셈 꼴: liveregion291 — 칸이 앞 걸음에 트리에 있었고 켜져 있으며 그 안 마디가 바뀜),
 * (라) 뒤에서 끝난 일(진척·다 열림·새 판 알림·문맥 잃음 안내)이 사용자가 둔 초점·연 칸을 빼앗지 않는지 — 어긴 것 목록 전체를 메시지로.
 * 331차 결정 거리 둘(D1 여는 중 진척이 연 메뉴를 닫음·D2 다 열림이 닫는 알림 상자 안 초점이 문서로)은 첫 화면 JS 여유(약 4 B) 때문에 두었다가
 * 332차에 고쳤다(보기 설정 메뉴 항목을 장면 카메라 조각으로 옮겨 만든 여유 — D1 setBusy는 덮개가 새로 뜰 때만 메뉴를 닫고, D2 closeNotice는 숨기는 상자 안
 * 초점을 ✕와 같은 곳으로). 실제 앱 (라) 셈은 어긴 것 0이어야 한다 — 다시 나오면 FIXED 글이 메시지에 든다.
 * (B) 결과 올리기(upload-artifact): 받아 쓰는 곳(download-artifact)이 없는 올리기는 보관 7일 이하(NC 317차 꼴 — 저장소 기본 90일이 쌓였다).
 * 파일 끝에 이 파일이 건 시계·가짜를 되돌린다(공용 규칙 18·19번). 기다림은 조건과 마감 시간(13번).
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
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── (A) 알림 자리 표 ─────────────────────────

type By = '사용자 동작' | '뒤에서 끝난 일' | '시계';
type Urgency = 'alert' | 'status' | 'polite' | '초점 옮김' | '모달' | '알림 아님';
type Verdict = '지킴' | '둠' | '결정 거리' | '고침' | '셈 밖';
interface Spot {
  what: string;
  /** 자리(파일:줄 — 331차 머리 기준, 문서용) */
  at: string;
  /** 실제 앱에서 문서를 연 뒤 붙어 있는 칸(있으면 role·aria-live를 본다 — opt면 없어도 됨) */
  sel?: string;
  opt?: boolean;
  role?: string | null;
  live?: string | null;
  by: By[];
  urgency: Urgency[];
  /** 끄거나 미루는 길 */
  off: string;
  verdict: Verdict;
  why: string;
}

/** .runtime/r331/interrupt-table.md 표 A(1~26줄) */
const SPOTS: Spot[] = [
  { what: '알림 상자', at: 'app.ts:647·3901', sel: '.notice', role: 'alert', live: null, by: ['사용자 동작', '뒤에서 끝난 일'], urgency: ['alert', 'status'], off: '✕(알림 닫기) — 시계로 사라지지 않고, 가벼운 글은 떠 있는 경고·오류를 덮지 않음(159차)', verdict: '지킴', why: 'alert는 오류·경고(열기·받기·저장 실패, 일부만 읽음·안내를 기억 못 함 — 일 실패·데이터 잃음)만, 안내(복사 결과·2점 투시 거절·문맥 잃음·되찾음·빈 장면·여러 파일)는 status(291차)' },
  { what: '여는 중 제목', at: 'app.ts:649', sel: '.busy-title', role: null, live: 'polite', by: ['사용자 동작', '뒤에서 끝난 일'], urgency: ['polite'], off: '「취소」·Esc·뒤로(290차)', verdict: '지킴', why: '덮개가 뜰 때·제목이 바뀔 때 한 번(247차) — 단계·%는 알림 칸 밖' },
  { what: '측정 띠 결과·안내 글', at: 'app.ts:670', sel: '.measure-bar[aria-label="측정"] > .mb-text', role: null, live: 'polite', by: ['사용자 동작'], urgency: ['polite'], off: '측정 끝내기 ✕·Esc·T — 패널을 연 동안 이 칸은 off(아래 띠가 말함)', verdict: '지킴', why: '같은 글은 마디 그대로(251차 putLive), 마우스를 따라 바뀌는 글은 툴팁(291차)' },
  { what: '측정 띠 잠깐 알림', at: 'app.ts:708', sel: '.measure-flash', role: 'status', live: null, by: ['사용자 동작', '시계'], urgency: ['status'], off: '1.6초 뒤 숨음 — 올린·초점 동안 둠(166·246차)·숨은 탭은 시계 멈춤(286차)', verdict: '지킴', why: '복사·안내 두기 누름의 결과' },
  { what: '고른 것 카드 글', at: 'app.ts:721', sel: '.sel-bar > .mb-text', role: null, live: 'polite', by: ['사용자 동작'], urgency: ['polite'], off: '선택 해제 ✕·Esc', verdict: '지킴', why: '고르기 결과' },
  { what: '카메라 띠 글(걷기·시야각)', at: 'app.ts:735', sel: '.cam-bar > .cam-text', role: null, live: null, by: ['사용자 동작'], urgency: ['알림 아님'], off: '카메라 띠 닫기 ✕', verdict: '지킴', why: '걷는 동안 그리기 틀마다 바뀌는 글은 알림 칸이 아님' },
  { what: '새 판 띠', at: 'app.ts:766·4362', sel: '.update-bar', role: 'status', live: null, by: ['뒤에서 끝난 일'], urgency: ['status'], off: '「나중에」(초점 그대로·숨는 띠 안이면 3D 보기) — site-kit은 탭이 보일 때만 새 판을 묻고 같은 판은 다시 알리지 않음', verdict: '지킴', why: '초점을 옮기지 않는 polite — 읽기 끝 뒤에 와도 하던 일 그대로' },
  { what: '측정값 칸 말풍선', at: 'vcb.ts:82', sel: '.vcb-msg', role: 'status', live: 'polite', by: ['사용자 동작'], urgency: ['status'], off: '다음 입력·Esc', verdict: '지킴', why: '친 값의 까닭 글' },
  { what: '패널 아래 띠', at: 'panel.ts:227·app.ts:2371', sel: '.pfoot', role: null, live: 'polite', by: ['사용자 동작', '시계'], urgency: ['polite'], off: '장면 재생 동안 off(322차) — 재생 멈춤(Esc·Space·3D 누름)', verdict: '지킴', why: '고른 것·측정 결과' },
  { what: '가상 커서 알림', at: 'keypick.ts:233', sel: '.kp-live', opt: true, role: 'status', live: null, by: ['사용자 동작'], urgency: ['status'], off: '키를 누른 채 되풀이 동안 off(294차)', verdict: '지킴', why: '키로 옮긴 자리' },
  { what: '측정 툴팁', at: 'measure.ts:1435', sel: '.measure-tip', opt: true, role: 'status', live: null, by: ['사용자 동작'], urgency: ['status'], off: '바뀌는 동안 off, 0.5초 그대로면 한 번(291차)', verdict: '지킴', why: '스냅 이름·진행 중 길이' },
  { what: '구성 찾기 찾은 수(둘)', at: 'infotab.ts:278·393', by: ['사용자 동작'], urgency: ['polite'], off: '칠 때 off, 멈추면 한 번(291차)', verdict: '지킴', why: '친 글의 결과' },
  { what: '그림 저장 진행', at: 'exporter.ts:363', by: ['사용자 동작'], urgency: ['polite'], off: '창 닫기·Esc', verdict: '지킴', why: '누름마다 한 번' },
  { what: '속성 전체 값 받기 실패', at: 'attrview.ts:79', by: ['사용자 동작'], urgency: ['alert'], off: '알림 아님 — 한 번 붙는 글', verdict: '지킴', why: '누른 일이 실패(급함 맞음)' },
  { what: '탭 몸통 받기 실패', at: 'panel.ts:146', by: ['사용자 동작'], urgency: ['alert'], off: '다시 시도 — 다시 그림은 role 없이(234차)', verdict: '지킴', why: '누른 탭이 열리지 않음(급함 맞음)' },
  { what: '바로 가기 안내 창', at: 'shortcuts.ts:139', by: ['사용자 동작'], urgency: ['모달', '초점 옮김'], off: '✕·Esc·바깥 — 연 곳으로 초점', verdict: '지킴', why: '사용자가 연 창 — 다 열림이 닫지 않음(293차)' },
  { what: '그림 저장 창', at: 'exporter.ts:411·app.ts:1385', by: ['사용자 동작', '뒤에서 끝난 일'], urgency: ['초점 옮김'], off: '취소·Esc — 새 문서가 열리면 닫힘(초점은 연 단추 — 293차)', verdict: '둠', why: '문서가 바뀌어 저장할 그림이 없어짐' },
  { what: '메뉴(테마·보기 설정·단면)', at: 'app.ts:3570·3865', by: ['사용자 동작', '뒤에서 끝난 일'], urgency: ['초점 옮김'], off: 'Esc·바깥·Tab', verdict: '고침', why: 'D1(332차 고침) — 여는 중 진척(해석 워커·올리기 묶음)마다 setBusy가 닫아 여는 동안 연 메뉴가 곧 닫히고 초점이 메뉴 단추로 갔다 → 덮개가 새로 뜰 때만 닫음' },
  { what: '겹친 것 목록', at: 'picklist.ts:243·app.ts:1388', by: ['사용자 동작', '뒤에서 끝난 일'], urgency: ['초점 옮김'], off: 'Esc·바깥 — 새 문서가 열리면 닫힘(초점 3D 보기 — 293차)', verdict: '둠', why: '고른 후보가 앞 문서의 것' },
  { what: '모형 연 뒤 초점(refreshChrome)', at: 'app.ts:3977', by: ['뒤에서 끝난 일'], urgency: ['초점 옮김'], off: '처음 화면 안 초점일 때만(숨는 칸) 3D 보기로', verdict: '지킴', why: 'NC 317차 꼴(다 열리면 늘 3D 보기로) 없음 — 열기 단추·Ctrl+O·끌어 놓기는 초점 그대로, 처음 화면 파일 열기·예제·최근 문서는 3D 보기로(44차)' },
  { what: '다 열림의 알림 닫기(setDoc)', at: 'app.ts:1383', by: ['뒤에서 끝난 일'], urgency: ['초점 옮김'], off: '없음', verdict: '고침', why: 'D2(332차 고침) — 숨기는 알림 상자 안 초점(✕·다시 시도·되돌리기)을 옮기지 않아 문서(body)로 빠졌다(✕ 누름 길만 focusIfLost) → closeNotice가 닫는 길 모두에서 ✕와 같은 곳으로' },
  { what: '덮개 숨김 초점(setBusy null)', at: 'app.ts:3852', by: ['뒤에서 끝난 일'], urgency: ['초점 옮김'], off: '덮개 안(「취소」) 초점일 때만', verdict: '지킴', why: '숨는 칸 안 초점만 옮김(194차)' },
  { what: '최근 문서 지움 되돌리기(10초)', at: 'app.ts:1013', by: ['사용자 동작', '시계'], urgency: ['status'], off: '올리거나 초점이 든 동안 10초로 되돌림', verdict: '지킴', why: '사용자가 지운 일의 되돌리기' },
  { what: '끌어 놓기 덮개', at: 'app.ts:817', by: ['사용자 동작'], urgency: ['알림 아님'], off: '끌기를 그만두면 걷힘(270·293차)', verdict: '지킴', why: '사용자가 끄는 동안만' },
  { what: '새 판 다시 읽기(controllerchange)', at: 'opencad-site-kit/pwa/client.ts:84', by: ['사용자 동작'], urgency: ['알림 아님'], off: '「새로 고침」을 고른 뒤에만', verdict: '셈 밖', why: 'site-kit 안 — 자리만' },
  { what: '설치 권유', at: '없음(beforeinstallprompt 0)', by: [], urgency: ['알림 아님'], off: '—', verdict: '셈 밖', why: '앱·site-kit 모두 띄우지 않음' },
];

/**
 * 332차에 고친 331차 결정 거리 — 실제 앱 (라) 셈에서 331차에 나오던 어긴 글(옛 코드의 글 그대로). 고친 뒤 셈은 어긴 것 0이어야 하고(아래 단언),
 * 이 글이 다시 나오면 되살아난 것이다
 */
const FIXED = [
  'D1 메뉴: 여는 중 진척 한 번에 연 메뉴가 닫힘(메뉴 열림 false · 초점 button.tbtn.icon-only)',
  'D2 알림 상자: 다 열린 뒤 알림 ✕의 초점이 문서로(숨은 칸 안)',
];

describe('331차 (A) 알림 자리 표 — 띄우는 것·급함·끄는 길(소스 글)', () => {
  it('표 26줄 셈: 갈래·판정, assertive 0, src/app의 aria-live 값은 polite·off뿐', () => {
    const c = checker();
    c.see(`표 줄 ${SPOTS.length}(26이어야)`, SPOTS.length === 26);
    const by = (v: Verdict): number => SPOTS.filter((s) => s.verdict === v).length;
    // 332차: 331차 결정 거리 둘(D1·D2)을 고쳤다 — 결정 거리 0·고침 2
    c.see(`판정 지킴·둠·결정 거리·고침·셈 밖 = ${[by('지킴'), by('둠'), by('결정 거리'), by('고침'), by('셈 밖')].join('·')}(20·2·0·2·2여야)`, [by('지킴'), by('둠'), by('결정 거리'), by('고침'), by('셈 밖')].join('·') === '20·2·0·2·2');
    const urg = (u: Urgency): number => SPOTS.filter((s) => s.urgency.includes(u)).length;
    // 급함 갈래: alert 셋(알림 상자·속성 값·탭 몸통 — 모두 일 실패)·초점 옮김 일곱(창 둘·메뉴·목록·연 뒤·알림 닫기·덮개 숨김)·모달 하나
    c.see(`급함 alert ${urg('alert')}·초점 옮김 ${urg('초점 옮김')}·모달 ${urg('모달')}(3·7·1이어야)`, urg('alert') === 3 && urg('초점 옮김') === 7 && urg('모달') === 1);
    const bg = SPOTS.filter((s) => s.by.includes('뒤에서 끝난 일')).map((s) => s.what);
    c.see(`뒤에서 끝난 일이 띄우는 자리 ${bg.length}(9여야 — ${bg.join('·')})`, bg.length === 9);
    for (const s of SPOTS) c.see(`${s.what}: 끄는 길·까닭이 빔`, !!s.off && !!s.why && !!s.at);
    const files = (readdirSync(join(ROOT, 'src/app')) as string[]).filter((f) => f.endsWith('.ts'));
    for (const f of files) {
      const text = read(`src/app/${f}`);
      // 주석 밖 assertive(글자 — 쓰는 곳 0)
      const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
      if (/assertive/.test(code)) c.see(`src/app/${f}: aria-live assertive`, false);
      for (const m of code.matchAll(/['"]aria-live['"][,:] *(?:[^'"\n]*\? *)?['"]([a-z]+)['"](?: *: *['"]([a-z]+)['"])?/g))
        for (const v of [m[1], m[2]]) if (v && v !== 'polite' && v !== 'off') c.see(`src/app/${f}: aria-live ${v}`, false);
    }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 틀(motion322 꼴) ─────────────────────────

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다 */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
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
function drain(): void {
  for (let i = 0; i < 10 && frames.size; i++) frame();
}
const fake = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번 — 진짜 시계에서만) */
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
      frame();
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// 알림 셈(liveregion291 꼴)
const REGION = '[aria-live], [role="status"], [role="alert"], [role="log"]';
function inTree(el: Element): boolean {
  if (!el.isConnected) return false;
  for (let e: Element | null = el; e; e = e.parentElement) if (e.hasAttribute('hidden') || e.getAttribute('aria-hidden') === 'true' || (e as HTMLElement).style?.display === 'none') return false;
  return true;
}
const textOf = (el: Element): string => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
const observers: MutationObserver[] = [];
/** 앱 뿌리의 읽힐 알림: step()은 앞 걸음 뒤 바뀐 칸 가운데 읽힐 것(칸·글) */
function listen(root: Element): () => string[] {
  const was = new WeakMap<Element, boolean>();
  const mark = (): void => {
    for (const r of root.querySelectorAll(REGION)) was.set(r, inTree(r));
  };
  const obs = new MutationObserver(() => {});
  obs.observe(root, { subtree: true, childList: true, characterData: true });
  observers.push(obs);
  mark();
  return () => {
    const changed = new Set<Element>();
    const fresh = new Set<Element>();
    for (const r of obs.takeRecords()) {
      const t = r.target instanceof Element ? r.target : r.target.parentElement;
      const cell = t?.closest(REGION);
      if (cell) changed.add(cell);
      for (const n of r.addedNodes) if (n instanceof Element) for (const x of [n, ...n.querySelectorAll(REGION)]) if (x.matches(REGION)) fresh.add(x);
    }
    const out: string[] = [];
    for (const c of changed)
      if (was.get(c) && !fresh.has(c) && inTree(c) && c.getAttribute('aria-live') !== 'off' && textOf(c)) out.push(`${c.localName}.${[...c.classList].join('.')} 「${textOf(c).slice(0, 40)}」`);
    for (const c of root.querySelectorAll('[role="alert"]')) if (inTree(c) && (!was.get(c) || fresh.has(c)) && textOf(c)) out.push(`alert 「${textOf(c).slice(0, 40)}」`);
    mark();
    return out;
  };
}

interface Cam {
  target: number[];
  yaw: number;
  pitch: number;
  distance: number;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; getCamera(): Cam; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  menu: HTMLElement | null;
  busy: boolean;
  sliding: boolean;
  walking: boolean;
  panel: { el: HTMLElement; foot: HTMLElement };
  els: { notice: HTMLElement; busy: HTMLElement; busyTitle: HTMLElement; updateBar: HTMLElement; themeBtn: HTMLButtonElement; sceneTabs: HTMLElement; camBar: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setBusy(name: string | null, fraction?: number, stage?: string): void;
  showNotice(kind: 'error' | 'warn' | 'info', title: string, text: string, light?: boolean): boolean;
  closeNotice(): void;
  offerUpdate(apply: () => void): void;
  setPanelOpen(on: boolean): void;
  setWalk(on: boolean): void;
  stopSlideshow(): void;
  onCamera(c: Cam): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
const NEXT = 'next.skp';

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let root: HTMLElement;

/** 초점이 사라졌는지(kbd.ts lost 꼴 — jsdom은 숨은 칸의 초점을 문서로 옮기지 않으므로 숨은 칸 안·떼어짐도 사라짐) */
const lostFocus = (): boolean => {
  const el = document.activeElement as HTMLElement | null;
  return !el || el === document.body || !el.isConnected || !!el.closest('[hidden]');
};
const focused = (): string => {
  const el = document.activeElement as HTMLElement | null;
  return !el || el === document.body ? 'body' : `${el.localName}${el.id ? `#${el.id}` : ''}.${[...el.classList].join('.')}`;
};

/**
 * 뒤에서 여는 파일(openBlob 차례 그대로): 덮개 뜸 → during(여는 동안 사용자가 하는 일) → 진척 알림 둘(해석 워커) → 「화면에 올리는 중」 → setDoc → 덮개 숨김
 */
async function openInBackground(during?: () => void): Promise<void> {
  a.setBusy(NEXT, 0.01, '해석 준비 중');
  during?.();
  for (const f of [0.3, 0.6]) a.setBusy(NEXT, f, '해석 중');
  a.setBusy(NEXT, 0.99, '화면에 올리는 중');
  await a.setDoc(sampleDoc());
  a.setBusy(null);
  drain();
  await settle();
}

beforeAll(async () => {
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — motion322과 같은 모듈, 맨 위 곁효과 없음)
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
  // 넓은 마우스 화면(어느 질의도 맞지 않음)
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
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  undo.push(() => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onError);
  });
  history.replaceState(null, '', '/opencad-skp/');
  root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await a.setDoc(sampleDoc());
  drain();
  await settle();
});
afterAll(() => {
  vi.useRealTimers();
  for (const o of observers.splice(0)) o.disconnect();
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 18·19번: matchMedia·그림 틀·ResizeObserver 가짜를 되돌리고 이 파일이 건 시계를 끈다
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

describe('331차 실제 앱 — 알림 자리·잦은 말하기·스스로 옮기는 초점', () => {
  it('(가) 문서를 연 화면: 표의 칸마다 role·aria-live가 표와 같고 assertive 0 — 알림 상자는 안내 status·경고·오류 alert, 새 판 띠는 초점을 옮기지 않는 status', async () => {
    const c = checker();
    const errs = uncaught.length;
    for (const s of SPOTS.filter((x) => x.sel)) {
      const el = root.querySelector(s.sel!);
      if (!el) {
        c.see(`${s.what}: 칸(${s.sel})이 없음`, !!s.opt);
        continue;
      }
      c.see(`${s.what}: role ${el.getAttribute('role')}(${s.role ?? '없음'}이어야)`, el.getAttribute('role') === (s.role ?? null));
      c.see(`${s.what}: aria-live ${el.getAttribute('aria-live')}(${s.live ?? '없음'}이어야)`, el.getAttribute('aria-live') === (s.live ?? null));
    }
    c.see(`assertive 칸 ${document.querySelectorAll('[aria-live="assertive"]').length}`, !document.querySelector('[aria-live="assertive"]'));
    // 알림 상자: 종류마다 role(안내는 하던 말을 끊지 않는 status)
    const n = a.els.notice;
    for (const [kind, want] of [
      ['info', 'status'],
      ['warn', 'alert'],
      ['error', 'alert'],
    ] as const) {
      a.showNotice(kind, '시험 알림', '');
      c.see(`알림 상자 ${kind}: role ${n.getAttribute('role')}(${want}이어야)`, n.getAttribute('role') === want);
      a.closeNotice();
    }
    // 새 판 띠: 뜨면서 초점·하던 칸 그대로, 「나중에」로 미룸
    const canvas = a.viewer!.canvas;
    canvas.focus();
    a.offerUpdate(() => {});
    c.see(`새 판 띠: 뜸 ${!a.els.updateBar.hidden}·role ${a.els.updateBar.getAttribute('role')}·초점 ${focused()}`, !a.els.updateBar.hidden && a.els.updateBar.getAttribute('role') === 'status' && document.activeElement === canvas);
    const later = [...a.els.updateBar.querySelectorAll('button')].find((b) => b.textContent === '나중에');
    later?.click();
    c.see(`새 판 띠 「나중에」: 숨음 ${a.els.updateBar.hidden}·초점 ${focused()}`, !!later && a.els.updateBar.hidden && document.activeElement === canvas);
    drain();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(나) 잦은 말하기: 여는 중 진척 30번·장면 재생 3걸음·걷기와 궤도 카메라 바뀜 30번씩 동안 읽힐 알림 0(덮개 제목만 뜰 때 한 번)', async () => {
    const c = checker();
    const errs = uncaught.length;
    const counts: Record<string, string[]> = {};
    a.setPanelOpen(true);
    drain();
    await settle();
    fake();
    try {
      // 여는 중 진척(해석 워커 40 ms 꼴)
      let step = listen(root);
      a.setBusy(NEXT, 0.01, '해석 준비 중');
      // 칸이 글과 함께 트리에 든 걸음(polite는 읽지 않음 — alert만) 뒤 한 박자(291차 sayShown 0.1초)에 한 번
      const shown = step();
      vi.advanceTimersByTime(200);
      counts['덮개 뜸'] = [...shown, ...step()];
      const ticks: string[] = [];
      for (let k = 1; k <= 30; k++) {
        a.setBusy(NEXT, k / 31, k < 20 ? '해석 중' : '화면에 올리는 중');
        vi.advanceTimersByTime(40);
        ticks.push(...step());
      }
      counts['진척 30번'] = ticks;
      a.setBusy(null);
      vi.advanceTimersByTime(200);
      counts['덮개 숨김'] = step();
      // 장면 재생 3걸음(패널을 연 채 — 322차가 아래 띠를 끔)
      const play = a.els.sceneTabs.querySelector<HTMLButtonElement>('.scene-play');
      c.see('시험 틀: 장면 재생 단추', !!play);
      step = listen(root);
      play?.click();
      const slides: string[] = [...step()];
      for (let k = 0; k < 3; k++) {
        vi.advanceTimersByTime(2000);
        drain();
        slides.push(...step());
      }
      c.see(`시험 틀: 재생 중(${a.sliding})`, a.sliding);
      a.stopSlideshow();
      counts['장면 재생 3걸음'] = slides;
      step();
      // 걷기(카메라 띠가 보임 — 띠 글은 알림 칸 아님)·궤도(걷기 끔) — 그리기 틀마다 카메라 바뀜 30번
      for (const walk of [true, false]) {
        a.setWalk(walk);
        drain();
        vi.advanceTimersByTime(200);
        step = listen(root);
        const cam = a.viewer!.getCamera();
        const moved: string[] = [];
        for (let k = 1; k <= 30; k++) {
          a.onCamera({ ...cam, yaw: cam.yaw + k * 0.02 });
          vi.advanceTimersByTime(16);
          drain();
          moved.push(...step());
        }
        if (walk) c.see(`시험 틀: 걷기 ${a.walking}·카메라 띠 보임 ${!a.els.camBar.hidden}`, a.walking && !a.els.camBar.hidden);
        counts[walk ? '걷기 30번' : '궤도 30번'] = moved;
      }
      vi.advanceTimersByTime(1000);
      counts['멈춘 뒤 1초'] = step();
    } finally {
      a.stopSlideshow();
      vi.useRealTimers();
    }
    const want: Record<string, number> = { '덮개 뜸': 1, '진척 30번': 0, '덮개 숨김': 0, '장면 재생 3걸음': 0, '걷기 30번': 0, '궤도 30번': 0, '멈춘 뒤 1초': 0 };
    for (const [k, n] of Object.entries(want)) c.see(`${k}: 읽힐 알림 ${counts[k]?.length}(${n}이어야) — ${counts[k]?.join(' / ') || '없음'}`, counts[k]?.length === n);
    c.see(`덮개 뜸: 제목 「${NEXT} 여는 중…」 한 번`, counts['덮개 뜸']?.[0]?.includes(`${NEXT} 여는 중`) === true);
    drain();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(라) 뒤에서 끝난 일(진척·다 열림·새 판 알림·문맥 잃음 안내)이 사용자가 둔 초점·연 칸을 빼앗지 않는다 — 어긴 것 0(332차: 331차 결정 거리 D1·D2 고침)', async () => {
    const c = checker();
    const errs = uncaught.length;
    const canvas = a.viewer!.canvas;
    // ① 3D 보기 초점: 여는 동안 새 판 띠·문맥 잃음 안내(가벼운 안내 — 뒤에서 옴)가 떠도 다 열린 뒤 그대로
    a.setPanelOpen(false);
    canvas.focus();
    await openInBackground(() => {
      a.offerUpdate(() => {});
      a.showNotice('info', '그래픽 문맥을 잃었습니다', '', true);
    });
    c.see(`① 3D 보기: 다 열린 뒤 초점 ${focused()}(3D 보기 그대로여야)`, document.activeElement === canvas);
    c.see(`① 새 판 띠는 그대로 떠 있음(${!a.els.updateBar.hidden})`, !a.els.updateBar.hidden);
    a.els.updateBar.hidden = true;
    // ② 도구 막대 「열기」(파일 고르기 뒤 초점이 돌아온 곳): 다 열린 뒤 그대로(NC 317차 꼴 — 늘 3D 보기로 — 없음)
    const openBtn = root.querySelector<HTMLButtonElement>('button.tbtn.primary');
    openBtn?.focus();
    await openInBackground();
    c.see(`② 열기 단추: 다 열린 뒤 초점 ${focused()}(열기 단추 그대로여야)`, !!openBtn && document.activeElement === openBtn);
    // ③ 패널 탭: 다 열린 뒤 같은 탭(다시 그린 탭 줄)
    a.setPanelOpen(true);
    drain();
    await settle();
    const tab = a.panel.el.querySelector<HTMLButtonElement>('.ptab[aria-selected="true"]');
    tab?.focus();
    const tabId = tab?.id;
    await openInBackground();
    c.see(`③ 패널 탭: 다 열린 뒤 초점 ${focused()}(${tabId} 그대로여야)`, !!tabId && !lostFocus() && (document.activeElement as HTMLElement | null)?.id === tabId);
    a.setPanelOpen(false);
    drain();
    // ④ 여는 동안 연 메뉴(테마): 진척 알림이 와도 열린 채·초점은 메뉴 안이어야 — D1
    canvas.focus();
    let menuAfterTick: string | null = null;
    await openInBackground(() => {
      a.els.themeBtn.click();
      c.see(`④ 시험 틀: 여는 동안 테마 단추로 메뉴가 열림(${!!a.menu}·초점 ${focused()})`, !!a.menu && !!a.menu.contains(document.activeElement));
      // 진척 알림 한 번(해석 워커) 뒤의 메뉴·초점
      a.setBusy(NEXT, 0.2, '해석 중');
      menuAfterTick = a.menu && a.menu.contains(document.activeElement) ? null : `D1 메뉴: 여는 중 진척 한 번에 연 메뉴가 닫힘(메뉴 열림 ${!!a.menu} · 초점 ${focused()})`;
    });
    if (menuAfterTick) c.see(menuAfterTick, false);
    if (a.menu) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    drain();
    // ⑤ 여는 동안 뜬 안내(문맥 잃음 — 뒤에서 옴)의 ✕에 초점: 다 열린 뒤 초점이 쓸 수 있는 곳이어야(3D 보기 — ✕ 누름과 같은 곳) — D2
    canvas.focus();
    await openInBackground(() => {
      a.showNotice('info', '그래픽 문맥을 잃었습니다', '', true);
      (a.els.notice.lastElementChild as HTMLElement | null)?.focus();
      c.see(`⑤ 시험 틀: 알림 ✕에 초점(${focused()})`, a.els.notice.contains(document.activeElement));
    });
    if (lostFocus()) c.see(`D2 알림 상자: 다 열린 뒤 알림 ✕의 초점이 문서로(${document.activeElement === document.body ? 'body' : '숨은 칸 안'})`, false);
    canvas.focus();
    drain();
    await settle();
    // 332차: D1·D2를 고쳐 어긴 것 0(되살아나면 FIXED 글이 그대로 나온다)
    expect(c.bad, `어긴 것 ${c.bad.length}(되살아난 332차 고침 ${c.bad.filter((b) => FIXED.includes(b)).length})`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });
});

// ───────────────────────── (B) 결과 올리기 ─────────────────────────

interface Upload {
  file: string;
  name: string;
  /** 단계 if(없으면 앞 단계가 모두 성공했을 때) */
  cond: string | null;
  paths: string[];
  days: number;
}
/** .runtime/r331/interrupt-table.md 표 B — 받아 쓰는 곳(download-artifact·tools·README·시험) 0, 331차 retention-days 7 */
const UPLOADS: Upload[] = [
  { file: 'mobile-validation.yml', name: 'content-history', cond: null, paths: ['site/content-history.json'], days: 7 },
  { file: 'mobile-validation.yml', name: 'mobile-validation', cond: 'always()', paths: ['.runtime/performance/*.json', '.runtime/performance/*.html', '.runtime/performance/*.png', '.runtime/performance/*.txt'], days: 7 },
];

describe('331차 (B) 결과 올리기 — 받아 쓰는 곳이 없는 올리기는 보관 7일 이하(NC 317차 꼴)', () => {
  it('워크플로의 upload-artifact 단계가 표와 같고(이름·조건·파일), download-artifact가 받지 않는 이름은 retention-days ≤ 7', () => {
    const c = checker();
    const dir = join(ROOT, '.github/workflows');
    const files = (readdirSync(dir) as string[]).filter((f) => /\.ya?ml$/.test(f));
    const got: Upload[] = [];
    const used = new Set<string>();
    for (const f of files) {
      const text = readFileSync(join(dir, f), 'utf8');
      for (const step of text.split(/^ {6}- /m).slice(1)) {
        if (/uses: actions\/download-artifact@/.test(step)) used.add(/^ {10}name: (.+)$/m.exec(step)?.[1]?.trim() ?? '*');
        if (!/^uses: actions\/upload-artifact@/m.test(step)) continue;
        const block = /^ {10}path: \|\n((?: {12}.+\n?)+)/m.exec(step)?.[1];
        const paths = block ? block.split('\n').map((l) => l.trim()).filter(Boolean) : [/^ {10}path: (.+)$/m.exec(step)?.[1]?.trim() ?? ''];
        got.push({ file: f, name: /^ {10}name: (.+)$/m.exec(step)?.[1]?.trim() ?? '', cond: /^ {8}if: (.+)$/m.exec(step)?.[1]?.trim() ?? null, paths, days: Number(/^ {10}retention-days: (\d+)\s*$/m.exec(step)?.[1] ?? 0) });
      }
    }
    const key = (u: Upload): string => `${u.file} ${u.name} 조건 ${u.cond ?? '없음'} 파일 ${u.paths.join(',')}`;
    c.see(`올리기 단계 ${got.map(key).join(' / ')} — 표 ${UPLOADS.map(key).join(' / ')}`, JSON.stringify(got.map(key)) === JSON.stringify(UPLOADS.map(key)));
    for (const u of got) if (!used.has(u.name) && !used.has('*')) c.see(`${u.file} ${u.name}: 받아 쓰는 곳 없는 올리기의 retention-days ${u.days || '없음(저장소 기본 90일)'} — 7 이하여야`, u.days > 0 && u.days <= 7);
    c.see(`download-artifact ${used.size}(받아 쓰는 곳 0 — 생기면 표를 고친다)`, used.size === 0);
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});
