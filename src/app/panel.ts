/**
 * 오른쪽 패널(폭 760px 미만이면 아래 시트): 태그·재질 / 구성(여러 단계 그룹·컴포넌트 나무) / 정보.
 * 아래 띠에는 고른 것과 측정 결과를 늘 보인다.
 *
 * 구성 나무: › 단추를 누르면 안쪽 그룹·컴포넌트를 펼친다. 펼친 단계는 3D에서 누를 때 고르는 단계도 정한다
 * (펼친 그룹 안을 누르면 그 안의 항목을 고른다 — "가장 안쪽" 방식이면 늘 가장 안쪽). 누르면 강조, 두 번 누르면 확대, 체크로 숨기기.
 * 노드가 아주 많아도 화면이 느려지지 않게 자식은 처음 CHILD_LIMIT개만 그리고 "더 보기"로 늘린다.
 *
 * 226차: 처음 탭(태그·재질 — 문서를 열면 곧바로 보임) 밖 탭 몸통(구성·선택·정보)은 정보 탭 조각(infotab.ts)에 두어 첫 화면 JS에서 뗐다(NC 210차 꼴).
 * 문서를 보인 패널이 그 조각을 미리 받고(show), 받기 전에 그 탭을 그리면 몸통을 비운 채 한 번만 받은 뒤 그 탭이면 다시 그린다(받지 못하면 console.error — 다음에 그릴 때 다시).
 * 228차: 받지 못하면 몸통 안에 알림 글과 다시 시도(loadFail — 빈 칸으로 남지 않게, WCAG 3.3.1·4.1.3). 거듭 그리기는 다시 받지 않고 다시 시도가 다시 받는다.
 * 229차: 다시 시도를 누른 뒤 또 받지 못하면 그 버튼이 새로 고침(reloadButton — 알림 상자 쪽 app.ts retryNote와 같은 규칙).
 */
import { onceImport } from './core';
import { h, icon, putLive } from './dom';
import { focusIfLost, focusSpot, listKeys, listRows, refocus, roveTree } from './kbd';
import type { MeasureToolResult } from './measure';
import type { PartRow } from './parts';
import {
  MAX_SECTION_PLANES,
  canHideSelection,
  folderHidden,
  measureAxes,
  measureLine,
  measureText,
  folderTags,
  fileMaterials,
  materialCount,
  materialImage,
  panelTabs,
  selectionParts,
  selectedNode,
  shapeCount,
  unitLabel,
  type PanelTab,
  type Selection,
  type SkpDoc,
  type TagRow,
} from './doc';
import { fmtCount, fmtPt, rgbCss } from './format';
import { coordDigits, mmPerSceneUnit } from './units';
import { hiddenByNodes, type PickMode } from './tree';
import { fileText as F, mix, nameText, type FileText, type Mixed } from './filetext';
import { mixNodes, mixText, uiName, uiText } from './i18n';
import { moreBtn } from './more';

/** 패널이 부르는 앱 기능 */
export interface PanelHost {
  setTagVisible(name: string, on: boolean): void;
  setAllTagsVisible(on: boolean): void;
  setOutlineVisible(index: number, on: boolean): void;
  setNodeVisible(node: number, on: boolean): void;
  setExpanded(node: number, on: boolean): void;
  collapseAll(): void;
  setPickMode(mode: PickMode): void;
  setShowSoft(on: boolean): void;
  /** 숨긴 형상 보기, objects면 숨긴 개체 보기(552차) */
  setShowHidden(on: boolean, objects?: boolean): void;
  setFolderVisible(folder: number, on: boolean): void;
  setAnnotationVisible(kind: 'texts' | 'dimensions' | 'guides' | 'sectionPlanes', on: boolean): void;
  /** 파일 단면(meta.sectionPlanes 차례) 적용, null = 끔 */
  setFileSection(index: number | null): void;
  /** 장면(meta.pages 차례) 적용 */
  applyPage(index: number): void;
  hideSelection(): void;
  isolateSelection(): void;
  unhideAll(): void;
  readonly isolated: boolean;
  /** 지금 그림자를 켰는지(549차 — 정보 탭 「그림자 보이기」. 없으면 파일·장면의 설정) */
  readonly shadowsOn?: boolean;
  /** 측정 도구 안내 글(없으면 null) */
  readonly measureHint: string | null;
  /** 최근 측정(새것이 앞) */
  readonly measureLogList: readonly MeasureToolResult[];
  /** 측정 도구(330차 — 결과 줄 약어 dx·dy·dz 풀이 axesNote만 읽는다, 측정 도구 조각을 받기 전 null) */
  readonly measureTool?: { readonly axesNote: string } | null;
  copyMeasure(which: number | 'all' | 'current'): void;
  /** 유입 ④-1: 주소로 연 파일을 이 앱으로 여는 링크 복사(정보 탭 — 없으면 단추 없음) */
  copyLink?(): void;
  /** 유입 ④-2: 연 파일을 품은 공유용 HTML로 저장(정보 탭 — 없으면 단추 없음) */
  saveShareHtml?(): void;
  /** 559차: 3D 파일 저장 창(정보 탭 — 없으면 단추 없음) */
  saveMesh?(): void;
  /** 561차: 고른 SKP(앞 판)와 지금 문서를 견준다(정보 탭 — 없으면 단추 없음) */
  compare?(file: File): void;
  /** 563차: 판 부품 목록(정보 탭 — 없으면 단추 없음) */
  plates?(): void;
  /** 600차: 장면들을 도면 한 벌로(정보 탭 — 없으면 단추 없음) */
  sheets?(): void;
  /** 558차: 컴포넌트 목록을 CSV로 저장(구성 탭 정의 표 — 없으면 단추 없음). 줄은 저장할 때 센다. 559차: null이면 재질 목록(재질 탭) */
  saveParts?(rows: (() => PartRow[]) | null): void;
  clearMeasureLog(): void;
  select(sel: Selection | null): void;
  /** 마지막으로 3D에서 누른 자리의 면·모서리 하나를 고른다(그룹을 고른 뒤 누른 면의 넓이를 볼 때) */
  selectPickedPart(): void;
  zoomToSelection(): void;
  closePanel(): void;
  readonly measuring: boolean;
  /** 3D 보기(151차 — 키보드로 누른 아래 띠 버튼이 없어지면 초점을 둘 마지막 곳) */
  readonly view?: HTMLElement | null;
}

/**
 * 목록이 아주 길 때 한 번에 그리는 줄 수(태그·재질 탭의 파일 단면과 구성 탭 한 단계 목록 — infotab.ts. 해석기가 한 단계 목록 1,000에서 멈춰 그쪽은 닿지 않는다).
 * 513차: 해석기가 단면을 모두 담아(전에는 1,000개에서 멈춤) 파일 단면은 이만큼씩 「… n개 더 보기」로 끝까지(이은 수는 문서의 childLimit — 누르면 다시 그려도 그대로)
 */
export const LIST_LIMIT = 2000;
/** 513차: 파일 단면 목록의 보이는 수 열쇠(문서의 childLimit — 나무 노드·infotab.ts의 −1~−6과 겹치지 않는 음수) */
const SECTIONS_KEY = -7;
/** 나무에서 한 노드의 자식을 처음에 그리는 수(더 보기로 늘린다 — 구성 탭 나무, infotab.ts) */
export const CHILD_LIMIT = 200;

/**
 * 정보 줄. file: 값이 파일 글(이름·설명 등 — 번역층에서 뺀다, 52차).
 * 이름 칸 dt·값 칸 dd를 줄 칸 div에 담고 부르는 곳이 dl로 묶는다(171차 — WCAG 1.3.1: span 둘일 때는 화면 읽기에 이름과 값이 짝 없는 두 글이었다.
 * 바로 가기 안내의 dl 꼴, HTML은 dl 안 dt·dd 묶음 div를 허용)
 */
export const row = (k: string, v: string, file?: boolean): HTMLElement =>
  h('div', { class: 'prop-row' }, h('dt', { class: 'k' }, k), h('dd', { class: 'v', title: v, translate: file ? 'no' : null }, v));
/** 앱이 지금 언어로 옮겨 넣은 속성(mixText — 파일 글을 끼운 글)을 번역층이 다시 옮기지 않게 */
export const keep = <E extends HTMLElement>(el: E, attrs = 'title'): E => (el.setAttribute('data-i18n-keep', attrs), el);
/**
 * 처음 탭 밖 탭 몸통 조각(infotab.ts — 52차 정보 탭, 226차부터 구성·선택 탭 몸통도, 그 안에서 속성 사전 칸 attrview.ts를 받는다). 받기 전 null
 */
let tabs: typeof import('./infotab') | null = null;
/**
 * 탭 몸통 조각 받기(한 번만 — 받는 동안·받은 뒤 같은 약속, 받지 못하면 비워 다음 부름에서 다시: core.ts onceImport).
 * 문서를 보인 패널이 미리 부르고, 시험은 패널을 그리기 전에 기다려 둔다(ci-guard 5)
 */
export const loadPanelTabs: () => Promise<typeof import('./infotab')> = onceImport(() => import('./infotab').then((m) => (tabs = m)));

/**
 * 228차: 나눠 받는 조각·사전을 받지 못한 알림 글 — {0}은 그 탭·창·칸의 보이는 이름 또는 언어 원어 이름(앱 글 조각 — 화면 언어로 옮겨 끼운다.
 * 원어 이름은 한글이 없어 번역기가 그대로 둔다). 까닭 글(브라우저의 영어 오류 글)은 넣지 않는다(부른 쪽이 콘솔에만).
 * 252차: lang — 원어 이름이면 그 언어(화면 마디에 lang — WCAG 3.1.2)
 */
export const loadFailText = (name: string, lang?: string): Mixed => {
  const n: FileText = { file: name, ui: true, lang };
  return mix`${n}을(를) 불러오지 못했습니다.`;
};
/**
 * 313차: 받지 못한 때 연결이 끊겼으면(navigator.onLine 거짓) 그 까닭 글(받기 실패 알림 상자의 글 칸·탭 몸통 알림 글 뒤·?open= 받기 실패 글), 아니면 빈 글.
 * 전에는 끊긴 동안에도 「…을(를) 불러오지 못했습니다.」뿐(까닭 없음)이거나 브라우저 영어 원문(「Failed to fetch」)이었다.
 * 376차: off — 기본은 지금 연결. 참이면 늘 까닭 글(연결이 돌아왔을 때 떠 있는 알림 글이 그 까닭인지 견준다 — app.ts bindWindow online)
 */
export const offlineText = (off = navigator.onLine === false): string => (off ? '인터넷 연결이 끊겼습니다. 연결되면 다시 시도하세요.' : '');
/** 228차: 다시 시도 버튼(알림 상자 — app.ts loadFailed — 와 탭 몸통 알림 글이 함께 쓴다). f는 누름 사건을 받지 않는 함수. 229차: 글을 받는다(새로 고침) */
export function retryButton(f: () => unknown, label = '다시 시도'): HTMLButtonElement {
  const b = h('button', { class: 'mini-btn' }, label);
  b.addEventListener('click', f);
  return b;
}
/**
 * 229차: 다시 시도를 누른 뒤 또 받지 못한 자리의 버튼 — 새로 고침(새 판과 옛 캐시가 엇갈리면 브라우저가 같은 문서에서 실패한 모듈 받기를 기억해
 * 다시 시도도 받지 못할 수 있다. 다시 읽으면 서비스 워커가 새 판을 준다). 다시 시도를 부르지 않는다(되풀이 고리 없음)
 */
export const reloadButton = (): HTMLButtonElement => retryButton(() => location.reload(), '새로 고침');
/**
 * 228차: 탭 몸통·그 안 칸 조각을 받지 못함 — 몸통 안 알림 글(role=alert — 지금 언어로 옮겨 넣는다: 옮긴 글은 번역층이 다시 바꾸지 않고, 언어를 바꾸면 패널이 다시 그린다)과 다시 시도.
 * 이름은 name(그 안 칸) 또는 지금 탭 버튼 글. 다시 시도는 초점을 지금 탭 버튼에 두고(눌린 버튼은 다시 그리며 없어진다) again(다시 받아 그 탭을 그림)을 부른다.
 * 229차: again이 null이면(다시 시도를 누른 뒤 또 받지 못함) 글은 그대로 두고 버튼만 새로 고침. 초점은 다시 시도가 맡긴 탭 버튼 그대로다
 * (받는 동안 몸통을 비워 눌린 버튼이 없어지므로 새로 고침이 생길 때 초점은 그 버튼에 없다)
 * 234차: 그 몸통에 바로 앞에 보인 실패 글과 같은 글(같은 버튼)이면 role 없이 넣는다(failShown — 앱이 다시 그릴 때 화면 읽기가 거듭 읽지 않게)
 */
export function loadFail(body: HTMLElement, again: (() => void) | null, name?: string): Node[] {
  // 몸통은 늘 지금 탭 버튼을 가리킨다(render — aria-labelledby)
  const tab = document.getElementById(body.getAttribute('aria-labelledby')!)!;
  // 313차: 연결이 끊겼으면 그 까닭을 덧붙인다(offlineText)
  const off = offlineText();
  const text = mixText(loadFailText(name ?? tab.textContent!)) + (off && ` ${uiText(off)}`);
  const key = (again ? '1' : '2') + text;
  // 316차: 글에 id(그릴 때마다 차례 — 문서에서 겹치지 않게), 버튼의 설명은 이 글 — 알림 상자의 다시 시도와 이름이 같아 가르지 못했다(WCAG 2.4.6)
  const id = `load-fail-${++failSeq}`;
  const p = h('p', { class: 'hint', id, role: failShown.get(body) === key ? undefined : 'alert' }, text);
  queueMicrotask(() => {
    if (p.isConnected && !p.closest('[hidden]')) failShown.set(body, key);
  });
  // 313차: 다시 시도를 누르면 그 몸통의 바로 앞 글 기록을 지운다 — 끊긴 동안 또 받지 못하면 같은 글·같은 버튼이라(전에는 새로 고침으로 바뀌어 읽혔다) 화면 읽기가 다시 읽게
  const b = again ? retryButton(() => (failShown.delete(body), tab.focus(), again())) : reloadButton();
  b.setAttribute('aria-describedby', id);
  return [p, b];
}
/** 316차: 받기 실패 글 id 차례 */
let failSeq = 0;
/**
 * 234차: 몸통마다 바로 앞에 보인 받기 실패 글의 열쇠(버튼 꼴 + 옮긴 글). 앱이 몸통을 다시 그리면(고르기·측정·펼침·장면·문서 다시 보이기 — 몸통을 비우고 다시 그린다)
 * 같은 글은 role=alert 없는 같은 글로 넣어 새 alert 마디가 생기지 않게 한다(WCAG 4.1.3 — 전에는 그릴 때마다 새 alert 마디라 사용자가 아무것도 누르지 않아도 거듭 읽힐 수 있었다).
 * 처음 보인 글, 다시 시도를 누른 뒤 또 받지 못한 글(버튼이 새로 고침 — 열쇠가 다르다), 다른 탭·언어의 글은 alert로 읽힌다. 그리기 차례(몸통 비우기)는 그대로다.
 * 그 차례가 끝난 뒤(마이크로태스크) 문서에 붙어 숨지 않은 마디만 보인 것으로 적는다: 선택 탭은 한 번 그릴 때 몸통을 두 번 그려(render·refreshSelection) 앞 마디는 떨어지고,
 * 속성 사전 칸은 받는 동안 다시 그린 떨어진 칸에도 넣으며, 닫힌 패널에 그린 글은 아직 보이지 않았다
 */
const failShown = new WeakMap<HTMLElement, string>();

/** 탭 몸통(infotab.ts)이 쓰는 패널 몫(226차 — 옮기기 전 패널 메서드가 쓰던 this의 것) */
export interface TabPanel {
  readonly host: PanelHost;
  /** 탭 몸통을 붙이는 칸(role=tabpanel) */
  readonly body: HTMLElement;
  /** 지금 탭을 다시 그린다(스크롤 자리는 지킨다) */
  rerender(): void;
  /** 목록 강조와 아래 띠만 맞춘다 */
  refreshSelection(): void;
  /** 보이기 체크·흐림만 맞춘다 */
  refreshVisibility(): void;
}
/** 안내 글 · 줄 끝 꼬리표(칩) · 줄 끝 수 */
export const hint = (text: string): HTMLElement => h('p', { class: 'hint' }, text);
export const chip = (text: string, title?: string): HTMLElement => h('span', { class: 'chip', title }, text);
export const countEl = (text: string): HTMLElement => h('span', { class: 'count' }, text);

export const section = (title: string, ...children: (Node | null)[]): HTMLElement =>
  h('section', { class: 'psec' }, h('h3', {}, title), ...children);
/**
 * 320차: 제목 아래 체크·단추 줄 무리의 절(보기·단면 평면·태그·재질, 정보 탭 장면) — 이름 없는 절은 화면 읽기에 아무 뜻 없는 칸이라 줄들이 한 묶음인지
 * 들리지 않았다(WCAG 1.3.1). 절을 묶음(group — 쓴 역할이라 영역은 아님)으로, 이름은 보이는 제목(번역층이 옮기는 그 글 — 새 글 0, 수 「N개」도 들림).
 * 모양 그대로(줄을 감싸는 목록 칸은 격자·줄 CSS가 바뀌어 두지 않음). id는 그릴 때마다 차례로(문서에 하나)
 */
export const groupSection = (title: string, ...children: (Node | null)[]): HTMLElement => {
  const id = `psec-${++groupSeq}`;
  return h('section', { class: 'psec', role: 'group', 'aria-labelledby': id }, h('h3', { id }, title), ...children);
};
let groupSeq = 0;

/** 아래 띠 버튼의 반대 동작 열쇠(151차 — 누름으로 그 버튼이 없어지면 초점을 둘 첫 곳, 150차 차례: 숨기기 ↔ 모두 보이기) */
const FOOT_BACK: Record<string, string> = { 'button|hide': 'button|show', 'button|show': 'button|hide' };

export class Panel {
  readonly el: HTMLElement;
  private readonly tabsEl: HTMLElement;
  private readonly body: HTMLElement;
  /** 아래 띠(알림 칸) — 앱이 장면 재생 동안 알림을 끈다(322차) */
  readonly foot: HTMLElement;
  private doc: SkpDoc | null = null;
  /** 최근 측정 목록을 펼쳐 두었는지(다시 그려도 지킨다) */
  private logOpen = false;
  /** 아래 띠 칸 → 열쇠(그린 바로 뒤 적음 — 151차) */
  private readonly footKeys = new WeakMap<Element, string>();
  /** 탭 몸통 조각을 받는 중인지(받는 중 깃발 — 거듭 그려도 받기·받은 뒤 다시 그리기는 한 번, 226차) */
  private tabsWait = false;
  /**
   * 228차: 탭 몸통 조각을 받지 못했는지(받는 중 깃발은 내리고 몸통에 알림 글 — 거듭 그려도·문서를 다시 보여도 다시 받지 않고, 다시 시도가 다시 받는다).
   * 229차: 0 받지 못한 적 없음·1 받지 못함(다시 시도)·2 다시 시도를 누른 뒤 또 받지 못함(새로 고침)·-1 다시 시도로 받는 중. 받으면 조각이 서서 더 읽지 않는다
   */
  private tabsFail = 0;
  /** 탭 몸통(infotab.ts)에 넘기는 패널 몫 */
  private readonly tabView: TabPanel;

  constructor(private readonly host: PanelHost) {
    this.tabsEl = h('div', { class: 'ptabs', role: 'tablist', 'aria-label': '패널 탭' });
    // APG Tabs(손으로 고르기): ←→·Home·End는 초점만, Enter·Space가 고른다. 고른 탭만 Tab 차례
    this.tabsEl.addEventListener('keydown', (e) => listKeys(e, [...this.tabsEl.querySelectorAll<HTMLElement>('[role=tab]')], 'ArrowLeft', 'ArrowRight'));
    const close = h('button', { class: 'icon-btn', title: '패널 닫기', 'aria-label': '패널 닫기', html: icon('close') });
    close.addEventListener('click', () => this.host.closePanel());
    this.body = h('div', { class: 'pbody', role: 'tabpanel', id: 'pbody' });
    this.foot = h('div', { class: 'pfoot', hidden: true, 'aria-live': 'polite' });
    // 498차(WAI-ARIA APG Landmark Regions — complementary는 다른 랜드마크 안에 두지 않음): 패널은 main(작업 공간) 안이라 이름 있는 section(region 「모형 패널」).
    // 전에는 aside(complementary)였다 — 랜드마크 목록 이름·자리는 그대로
    this.el = h('section', { class: 'panel', id: 'side-panel', 'aria-label': '모형 패널', hidden: true }, h('div', { class: 'phead' }, this.tabsEl, close), this.body, this.foot);
    this.tabView = {
      host,
      body: this.body,
      rerender: () => this.rerender(),
      refreshSelection: () => this.refreshSelection(),
      refreshVisibility: () => this.refreshVisibility(),
    };
  }

  show(d: SkpDoc | null): void {
    const same = d === this.doc;
    this.doc = d;
    if (d && !panelTabs(d).some(([k]) => k === d.panelTab)) d.panelTab = 'tags';
    // 문서를 보이면 처음 탭 밖 탭 몸통 조각을 미리 받는다(그 탭을 고를 때 기다리지 않게 — 226차. 받지 못한 뒤에는 그 탭의 다시 시도가 받는다 — 228차)
    if (d) this.needTabs();
    this.render(same);
  }

  /**
   * 탭 몸통 조각을 한 번만 받는다(받는 중 깃발). 받은 뒤 지금 탭이 그 조각의 탭이면 다시 그린다.
   * 228차: 받지 못하면 받는 중 깃발을 내리고 실패 깃발(까닭은 console.error) — 지금 탭이 그 조각의 탭이면 몸통을 알림 글로 다시 그린다(전에는 빈 칸)
   */
  private needTabs(): void {
    if (tabs || this.tabsWait || this.tabsFail > 0) return;
    this.tabsWait = true;
    const done = (): void => {
      this.tabsWait = false;
      if (this.doc && this.doc.panelTab !== 'tags') this.render(true);
    };
    loadPanelTabs().then(done, (e: unknown) => {
      // 313차: 끊긴 동안 받지 못한 것은 「다시 시도 뒤 또 받지 못함」(새로 고침)으로 세지 않는다 — 서비스 워커가 맡지 않은 쪽을 새로 고치면
      // 브라우저의 연결 없음 쪽이 되어 연 문서를 잃는다. 이어진 뒤 다시 시도가 다시 받고, 그때도 받지 못해야 새로 고침(229차)
      this.tabsFail = this.tabsFail < 0 && navigator.onLine !== false ? 2 : 1;
      console.error(e);
      done();
    });
  }

  /** 지금 탭을 다시 그린다(펼치기·더 보기 등). 스크롤 자리는 지킨다 */
  rerender(): void {
    this.render(true);
  }

  /** 고르기·측정이 바뀌었을 때(목록 강조와 아래 띠만) */
  refreshSelection(reveal = false): void {
    const d = this.doc;
    if (!d) return;
    if (d.panelTab === 'entity') {
      const spot = focusSpot(this.body);
      this.body.innerHTML = '';
      this.renderBody(d);
      refocus(this.body, spot);
    }
    const key = selKey(d.selection);
    for (const el of this.body.querySelectorAll<HTMLElement>('[data-sel]')) {
      const on = el.dataset.sel === key;
      el.classList.toggle('sel', on);
      // 나무 줄은 고름(aria-selected), 재질 줄(버튼)·정의 표 줄(줄 안 버튼 — 표 줄의 aria-selected는 grid 안에서만 뜻이 있다)은
      // 누르면 고르고 다시 누르면 푸는 토글이라 눌림으로(186차 — 단면 줄 꼴, 전에는 클래스만 바뀌어 화면 읽기에 고른 줄이 없었다)
      if (el.getAttribute('role') === 'treeitem') el.setAttribute('aria-selected', on ? 'true' : 'false');
      else (el.localName === 'button' ? el : el.querySelector('button'))?.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    // 492차: 나무에 Tab으로 들어오면 고른 줄(APG Tree View) — 다시 그린 나무(그릴 때는 고른 표시 전이라 첫 줄이었다)·고르기만 바뀐 나무 모두.
    // 초점이 그 나무 안이면 옮긴 줄 그대로(로빙)
    for (const tree of this.body.querySelectorAll('[role=tree]')) if (!tree.contains(document.activeElement)) roveTree(tree);
    // 507차: 고른 줄만(켠 파일 단면 줄도 .sel — 태그·재질 탭에서 3D로 고를 때마다 그 단면 줄로 굴렀다)
    // 550차: 아래 띠를 먼저 그린다 — 띠가 생기며 몸통이 짧아져, 줄 끝 쪽에서 Enter로 고른 줄이 띠 밑으로 들어갔다(WCAG 2.4.11). 초점이 고른 줄이면 그 줄도 굴린다
    this.renderFoot();
    const row = this.body.querySelector('[data-sel].sel');
    if (row && (reveal || row.contains(document.activeElement))) row.scrollIntoView?.({ block: 'nearest' });
  }

  /** 보이기 상태(태그·항목·노드)가 바뀌었을 때 */
  refreshVisibility(): void {
    const d = this.doc;
    if (!d) return;
    for (const cb of this.body.querySelectorAll<HTMLInputElement>('input[data-tag]')) cb.checked = !d.hiddenTags.has(cb.dataset.tag!);
    for (const cb of this.body.querySelectorAll<HTMLInputElement>('input[data-folder]')) cb.checked = !d.hiddenFolders.has(Number(cb.dataset.folder));
    // 숨긴 폴더 안의 태그·폴더는 흐리게
    // 352차: 이름 → 태그는 한 번 모아 찾는다(전에는 줄마다 태그 전체를 훑어 태그 수의 제곱 — 태그 1만이면 태그 탭 그리기·보이기 바꿈마다 jsdom 14초, 1천은 0.3초).
    // 같은 이름이 둘이면 앞 태그(find와 같게 — 거꾸로 넣어 앞 것이 남음)
    const byName = new Map(d.tags.map((t) => [t.name, t] as const).reverse());
    for (const el of this.body.querySelectorAll<HTMLElement>('[data-tagrow]')) {
      const t = byName.get(el.dataset.tagrow!);
      el.classList.toggle('dimmed', !!t && t.folder >= 0 && folderHidden(d, t.folder));
    }
    for (const el of this.body.querySelectorAll<HTMLElement>('[data-folderrow]')) {
      const p = d.tagFolders[Number(el.dataset.folderrow)]?.parent ?? -1;
      el.classList.toggle('dimmed', p >= 0 && folderHidden(d, p));
    }
    this.renderFoot();
    for (const cb of this.body.querySelectorAll<HTMLInputElement>('input[data-outline]')) cb.checked = !d.hiddenOutline.has(Number(cb.dataset.outline));
    const t = d.tree;
    // 546차: 태그가 꺼진 줄도 흐리게(구성 탭 줄은 탭 몸통 조각을 받은 뒤에만 있다)
    const off = tabs?.rowTagOff(d);
    if (t)
      for (const el of this.body.querySelectorAll<HTMLElement>('[data-node]')) {
        const n = Number(el.dataset.node);
        const cb = el.querySelector<HTMLInputElement>('input[type=checkbox]');
        if (cb) cb.checked = !d.hiddenNodes.has(n);
        // 조상이 숨으면 흐리게
        el.classList.toggle('dimmed', (t.parent[n]! >= 0 && hiddenByNodes(t, d.hiddenNodes, t.parent[n]!)) || !!off?.(n));
      }
  }

  private render(keepScroll = false): void {
    const d = this.doc;
    const top = keepScroll ? this.body.scrollTop : 0;
    // 다시 그려도 키보드 초점은 같은 자리로(탭·줄·체크 — 지우면 body로 사라졌다)
    const spot = focusSpot(this.el);
    this.tabsEl.innerHTML = '';
    this.body.innerHTML = '';
    if (!d) {
      this.renderFoot();
      return;
    }
    this.body.setAttribute('aria-labelledby', `ptab-${d.panelTab}`);
    for (const [k, label] of panelTabs(d)) {
      const on = k === d.panelTab;
      const b = h('button', { class: `ptab${on ? ' on' : ''}`, role: 'tab', id: `ptab-${k}`, 'aria-controls': 'pbody', tabindex: on ? '0' : '-1', 'aria-selected': on ? 'true' : 'false' }, label);
      b.addEventListener('click', () => {
        if (d.panelTab === k) return;
        d.panelTab = k as PanelTab;
        this.render();
        // 507차: 다른 탭에서 고른 줄은 구성 탭을 열 때 보이게
        if (k === 'outline') this.refreshSelection(true);
      });
      this.tabsEl.append(b);
    }
    this.renderBody(d);
    this.refreshSelection();
    this.refreshVisibility();
    if (keepScroll) this.body.scrollTop = top;
    refocus(this.el, spot);
  }

  /**
   * 지금 탭 몸통: 태그·재질은 여기서, 구성·선택·정보는 탭 몸통 조각이(받기 전이면 몸통을 비운 채 받는다 — 226차).
   * 받지 못했으면 알림 글과 다시 시도(228차 — 누르면 실패 깃발을 풀고 다시 그려 다시 받는다). 다시 시도 뒤 또 받지 못했으면 새로 고침(229차)
   */
  private renderBody(d: SkpDoc): void {
    if (d.panelTab === 'tags') this.renderTags(d);
    else if (d.panelTab === 'cmp') d.compare?.render(this.body);
    else if (d.panelTab === 'plates') d.plates?.render(this.body);
    else if (d.panelTab === 'sheets') d.sheets?.render(this.body);
    else if (!tabs && this.tabsFail > 0) this.body.append(...loadFail(this.body, this.tabsFail > 1 ? null : () => ((this.tabsFail = -1), this.render(true))));
    else if (!tabs) this.needTabs();
    else if (d.panelTab === 'outline') tabs.renderOutline(this.tabView, d);
    else if (d.panelTab === 'entity') tabs.renderEntity(this.tabView, d);
    else this.body.append(...tabs.infoSections(d, (i) => this.host.applyPage(i), () => this.host.copyLink?.(), this.host.saveShareHtml ? () => this.host.saveShareHtml?.() : undefined, this.host.shadowsOn, this.host.saveMesh && (() => this.host.saveMesh?.()), this.host.compare && ((f) => this.host.compare?.(f)), this.host.plates && (() => this.host.plates?.()), this.host.sheets && (() => this.host.sheets?.())));
  }

  // ───────────────────────── 태그·재질 ─────────────────────────

  private renderTags(d: SkpDoc): void {
    const x = d.extras;
    /** 552차: 까닭에 bit가 든 숨긴 것이 있는지 */
    const hiddenBy = (bit: number): boolean => !!x && [...x.hidden.values()].some((why) => why & bit);
    const amount = (faces: number, segments: number): string => (faces || segments ? `면 ${fmtCount(faces)} · 선분 ${fmtCount(segments)}` : '없음');
    const toggle = (label: string, count: string, on: boolean, disabled: boolean, set: (v: boolean) => void, title: string): HTMLElement => {
      const cb = h('input', { type: 'checkbox', 'aria-label': label });
      cb.checked = on;
      cb.disabled = disabled;
      cb.addEventListener('change', () => set(cb.checked));
      // opt: 앱 글(모형 이름이 아님)이라 자르지 않고 줄을 바꾼다(44차 — 독일어 "Versteckte Funktionen anzeigen"이 말줄임으로 잘렸다)
      return h('label', { class: `prow opt${disabled ? ' off' : ''}`, title }, cb, h('span', { class: 'name' }, label), countEl(count));
    };
    const view: HTMLElement[] = [];
    if (x)
      view.push(
        toggle(
          '부드러운 모서리 보기',
          x.softSegments ? `선분 ${fmtCount(x.softSegments)}` : '없음',
          d.showSoft,
          !x.soft.size,
          (v) => this.host.setShowSoft(v),
          '곡면을 이루는 부드러운·매끈한 모서리를 옅은 선으로 보입니다(SketchUp 화면에서는 숨는 선)',
        ),
        toggle(
          '숨긴 형상 보기',
          amount(x.hiddenFaces - x.objectFaces, x.hiddenSegments - x.objectSegments),
          d.showHidden,
          !hiddenBy(1),
          (v) => this.host.setShowHidden(v),
          '모형에서 숨긴 면·모서리를 반투명 면과 점선으로 보입니다(숨긴 그룹·컴포넌트 안의 것은 "숨긴 개체 보기"도 켜야 보임)',
        ),
        toggle(
          '숨긴 개체 보기',
          amount(x.objectFaces, x.objectSegments),
          d.showHiddenObjects,
          !hiddenBy(2),
          (v) => this.host.setShowHidden(v, true),
          '모형에서 숨긴 그룹·컴포넌트를 반투명 면과 점선으로 보입니다',
        ),
      );
    // 주석: 파일에 있는 것만 켜고 끄기를 보인다
    const items = d.annotationItems;
    const texts = d.texts.length;
    const dims = d.dimensions.length;
    if (texts || items?.leaders.length)
      view.push(toggle('글 보기', `${fmtCount(texts)}개`, d.showTexts, false, (v) => this.host.setAnnotationVisible('texts', v), '모형의 글(문자)과 지시선을 보입니다'));
    if (dims || items?.dimensions.length)
      view.push(toggle('치수 보기', `${fmtCount(dims)}개`, d.showDimensions, false, (v) => this.host.setAnnotationVisible('dimensions', v), '모형의 치수선과 치수 글을 보입니다'));
    if (items?.guides.length)
      view.push(toggle('보조선 보기', `묶음 ${fmtCount(items.guides.length)}`, d.showGuides, false, (v) => this.host.setAnnotationVisible('guides', v), '보조선(안내선)·보조점을 점선으로 보입니다'));
    if (d.sectionPlanes.length || items?.sectionPlanes.length)
      view.push(
        toggle('단면 기호 보기', `${fmtCount(d.sectionPlanes.length)}개`, d.showSectionPlanes, false, (v) => this.host.setAnnotationVisible('sectionPlanes', v), '파일에 놓인 단면 평면의 기호(사각형)를 보입니다'),
      );
    if (view.length) this.body.append(groupSection('보기', ...view));

    // 파일 단면: 누르면 켜고 끈다(여러 개 — 모형 단면은 모형 전체, 그룹·컴포넌트 안 단면은 그 그룹 안쪽만 자른다)
    if (d.sectionPlanes.length) {
      const list = h('div', { class: 'plist' });
      const add = (i: number): HTMLElement => {
        const sp = d.sectionPlanes[i]!;
        const on = d.fileSections.includes(sp.index);
        const b = h(
          'button',
          { class: `prow pick${on ? ' sel' : ''}`, 'aria-pressed': on ? 'true' : 'false', title: on ? '누르면 이 단면을 끕니다' : '누르면 이 단면으로 자릅니다(같은 그룹의 다른 단면은 꺼짐)' },
          // 279차: 단면 이름(파일 글)은 브라우저 쪽 번역도 옮기지 않게(번역층은 .plist .name을 건너뜀) — 이름 없으면 앱 글 「단면 n」이라 둔다
          h('span', { class: 'swatch sec', 'aria-hidden': 'true' }),
          h('span', { class: 'name', translate: sp.name ? 'no' : null }, sp.name || uiText(`단면 ${i + 1}`)),
          sp.active ? chip('활성', '파일에서 활성인 단면') : null,
          sp.node >= 0 ? chip('그룹 안', '그룹·컴포넌트 안의 단면 — 그 그룹 안쪽만 자릅니다') : null,
          // 태그 이름(파일 글)
          sp.tag ? h('span', { class: 'count', translate: 'no' }, sp.tag) : null,
        );
        b.addEventListener('click', () => this.host.setFileSection(sp.index));
        return list.appendChild(b);
      };
      const total = d.sectionPlanes.length;
      const shown = Math.min(total, d.childLimit.get(SECTIONS_KEY) ?? LIST_LIMIT);
      for (let i = 0; i < shown; i++) add(i);
      const more = moreBtn(total, shown, LIST_LIMIT, (from, to) => {
        d.childLimit.set(SECTIONS_KEY, to);
        const first = add(from);
        for (let i = from + 1; i < to; i++) add(i);
        return first;
      });
      const sk = d.sectionSkipped;
      const notes: string[] = [];
      if (sk.scope) notes.push(`그룹 안 단면 ${fmtCount(sk.scope)}개는 모형이 너무 커서 그 그룹만 자를 수 없어 적용하지 않았습니다.`);
      if (sk.limit) notes.push(`단면은 한 번에 ${MAX_FILE_SECTIONS}개까지라 ${fmtCount(sk.limit)}개는 적용하지 않았습니다.`);
      this.body.append(
        groupSection(
          `단면 평면 ${fmtCount(d.sectionPlanes.length)}개`,
          list,
          more,
          d.fileSections.length
            ? h(
                'div',
                { class: 'pbar' },
                (() => {
                  const off = h('button', { class: 'mini-btn' }, '파일 단면 모두 끄기');
                  off.addEventListener('click', () => this.host.setFileSection(null));
                  return off;
                })(),
              )
            : null,
          ...notes.map(hint),
        ),
      );
    }

    // 태그: 폴더 없는 태그 → 폴더(앞 순회 차례)와 그 안 태그
    const tags = d.tags;
    const allOn = h('button', { class: 'mini-btn' }, '모두 보기');
    const allOff = h('button', { class: 'mini-btn' }, '모두 숨기기');
    allOn.addEventListener('click', () => this.host.setAllTagsVisible(true));
    allOff.addEventListener('click', () => this.host.setAllTagsVisible(false));
    const list = h('div', { class: 'plist' });
    const tagRow = (t: TagRow, depth: number): HTMLElement => {
      const name = F(t.name);
      const cb = h('input', { type: 'checkbox', 'data-tag': t.name, 'aria-label': mixText(mix`태그 ${name} 보이기`), 'data-i18n-keep': 'aria-label' });
      cb.checked = !d.hiddenTags.has(t.name);
      cb.disabled = !t.hasGeometry;
      cb.addEventListener('change', () => this.host.setTagVisible(t.name, cb.checked));
      const count = t.faces !== null ? shapeCount(t.faces, t.edges) : '';
      return h(
        'label',
        {
          class: `prow${t.hasGeometry ? '' : ' off'}`,
          'data-tagrow': t.name,
          style: depth ? `padding-left:${8 + depth * 14}px` : undefined,
          // 234차: 면·모서리 수를 모르면(tagStats가 없는 장면 묶음 태그 — doc.ts tagRows) 모르는 수 조각을 빼고 이름만(233차 상태 막대·정보 탭 줄 꼴 — 전에는 「이름: 면 — · 모서리 —」).
          // 한쪽만 아는 꼴은 해석기가 만들지 않아(tagStats는 늘 둘 다 수) 새 틀 없이 이름만 — 아는 면 수는 같은 줄 수 칩이 보인다
          title: mixText(!t.hasGeometry ? mix`${name}: 그릴 것이 없는 태그` : t.faces !== null && t.edges !== null ? mix`${name}: 면 ${fmtCount(t.faces)} · 모서리 ${fmtCount(t.edges)}` : [name]),
          'data-i18n-keep': 'title',
        },
        cb,
        // 326차(WCAG 1.1.1): 태그 색 칸은 뜻 있는 그림(「태그 색으로 칠하기」의 그 색)이라 그림 역할에 이름 = 칠한 색 값(한글 없는 값 — 새 원문 없음),
        // 풀이 「태그 색」은 설명으로 그대로. 전에는 빈 칸이라 화면 낭독기에 색이 없었다(NC 312차 공구 표 색 견본 꼴)
        t.color ? h('span', { class: 'swatch tag', style: `background:${rgbCss(t.color)}`, role: 'img', 'aria-label': rgbCss(t.color), title: '태그 색' }) : null,
        h('span', { class: 'name', translate: 'no' }, t.name),
        t.default ? chip('기본') : null,
        t.lineStyle ? keep(chip('점선', mixText(mix`선 종류: ${F(t.lineStyle)} — 이 태그의 모서리를 점선으로 그립니다`))) : null,
        !t.visible ? chip('숨김', '파일에서 숨긴 태그') : null,
        countEl(t.hasGeometry ? count : '비어 있음'),
      );
    };
    for (const t of tags) if (t.folder < 0 || t.folder >= d.tagFolders.length) list.append(tagRow(t, 0));
    const depthOf = (f: number): number => {
      let k = 0;
      for (let p = d.tagFolders[f]?.parent ?? -1; p >= 0 && k < 64; p = d.tagFolders[p]?.parent ?? -1) k++;
      return k;
    };
    d.tagFolders.forEach((f, i) => {
      const depth = depthOf(i);
      // 180차: 이름 없는 폴더는 보이는 자리 글(앱 글 — 지금 언어)을 체크 이름·줄 풀이에도 둔다(빈 이름이면 「태그 폴더  보이기」라 보이는 글을 품지 않았다 — 2.5.3)
      const name = f.name ? F(f.name) : nameText('(이름 없는 폴더)');
      const cb = h('input', { type: 'checkbox', 'data-folder': String(i), 'aria-label': mixText(mix`태그 폴더 ${name} 보이기`), 'data-i18n-keep': 'aria-label' });
      cb.checked = !d.hiddenFolders.has(i);
      cb.addEventListener('change', () => this.host.setFolderVisible(i, cb.checked));
      list.append(
        h(
          'label',
          {
            class: 'prow folder',
            'data-folderrow': String(i),
            style: depth ? `padding-left:${8 + depth * 14}px` : undefined,
            title: mixText(mix`태그 폴더 ${name} — 숨기면 안의 태그가 모두 숨습니다`),
            'data-i18n-keep': 'title',
          },
          cb,
          h('span', { class: 'fold-ico', html: icon('folder', 14) }),
          h('span', { class: 'name', translate: 'no' }, f.name || uiText('(이름 없는 폴더)')),
          countEl(`태그 ${fmtCount(folderTags(d, i).length)}`),
        ),
      );
      for (const t of tags) if (t.folder === i) list.append(tagRow(t, depth + 1));
    });
    this.body.append(
      groupSection(`태그 ${fmtCount(tags.length)}개`, tags.length ? h('div', { class: 'pbar' }, allOn, allOff) : null, tags.length ? list : hint('태그가 없습니다.')),
    );

    const mats = d.materials;
    const mlist = h('div', { class: 'plist' });
    // 505차: 재질도 태그처럼 모두 그린다(사용자 원칙 — 자르지 않음). 전에는 2,000에서 잘라 그 밖의 재질은 목록에서 볼 길이 없었다
    for (const m of mats) {
      const sel: Selection = { kind: 'material', name: m.name };
      const tex = materialImage(d, m);
      const swatch = tex
        ? h('img', {
            class: 'swatch tex',
            src: tex,
            alt: '',
            loading: 'lazy',
            decoding: 'async',
            title: mixText(mix`무늬 그림: ${F(d.images?.materials.get(m.folder!)?.name ?? '')}`),
            'data-i18n-keep': 'title',
          })
        : h('span', { class: 'swatch', style: `background:${rgbCss(m.color)};opacity:${Math.max(0.3, m.color[3])}` });
      const b = h(
        'button',
        { class: 'prow pick', 'data-sel': selKey(sel), title: mixText(m.meshIds.length ? mix`${nameText(m.name)} — 누르면 이 재질의 면을 강조합니다` : mix`${nameText(m.name)}: 보이는 면에 쓰지 않은 재질`), 'data-i18n-keep': 'title' },
        swatch,
        h('span', { class: 'name', translate: 'no' }, uiName(m.name)),
        m.textured
          ? m.texture || !m.meshIds.length
            ? chip('무늬', m.texture ? '무늬(텍스처) 재질 — 3D에 무늬 그림을 입혔습니다' : undefined)
            : chip('무늬 · 평균색', '무늬(텍스처) 재질 — 무늬 그림을 쓸 수 없어(없거나 한도를 넘음) 3D에서는 무늬의 평균색으로 보입니다')
          : null,
        m.color[3] < 0.999 ? chip('투명', '반투명 재질') : null,
        m.attrs != null && chip('속성', '속성 사전'),
        countEl(materialCount(m)),
      );
      b.addEventListener('click', () => this.host.select(selKey(d.selection) === selKey(sel) ? null : sel));
      mlist.append(b);
    }
    let csv: HTMLElement | null = null;
    if (mats.length && this.host.saveParts) {
      csv = h('button', { class: 'mini-btn', title: '재질마다 앞면과 뒷면의 면 수와 넓이를 적은 표 파일입니다. 앞뒤에 같은 재질을 칠한 면은 양쪽에 모두 셉니다.' }, 'CSV 받기');
      csv.addEventListener('click', () => this.host.saveParts!(null));
      csv = h('div', { class: 'pbar' }, csv);
    }
    this.body.append(
      groupSection(
        `재질 ${fmtCount(fileMaterials(mats))}개`,
        csv,
        mats.length ? mlist : hint('재질이 없습니다.'),
      ),
    );
  }

  // ───────────────────────── 아래 띠 ─────────────────────────

  private renderFoot(): void {
    const d = this.doc;
    const f = this.foot;
    // 통째로 다시 그려 떼어질 칸에 초점이 있으면 그 열쇠(지난 그리기 때 적어 둔 것 — 151차)
    const a = document.activeElement;
    const key = a && f.contains(a) ? this.footKeys.get(a) : undefined;
    if (!d) {
      putLive(f);
      f.hidden = true;
      return;
    }
    const lines: HTMLElement[] = [];
    const u = unitLabel(d.scene.units);
    const text = selectionParts(d, d.selection, d.pick);
    if (text.length) {
      // 이름·태그 같은 파일 글은 그대로, 앱 글만 지금 언어로(언어를 바꾸면 다시 그린다)
      lines.push(h('div', {}, h('b', {}, '고른 것 '), h('span', { 'data-i18n-skip': '' }, ...mixNodes(text))));
      if (d.pick) lines.push(h('div', { class: 'dim' }, `점 ${fmtPt(d.pick.point, coordDigits(d.scene.units))}${u ? ` ${u}` : ''}`));
      const n = selectedNode(d, d.selection);
      if (d.tree && n !== null && n >= 0 && d.tree.childCount[n]! > 0 && !d.expanded.has(n) && d.pickMode === 'open')
        lines.push(h('div', { class: 'dim' }, '안쪽 항목을 고르려면 3D에서 두 번 누르거나 목록에서 › 버튼으로 펼치세요.'));
    }
    // 고른 그룹·컴포넌트: 숨기기·분리해서 보기, 숨긴 것이 있으면 모두 보이기.
    // 513차: 「숨기기」는 나무 눈과 같은 판정(canHideSelection — 구간을 버린 큰 나무의 나누지 않은 단계는 나무 눈처럼 없음). 분리는 숨길 수 있는 것만 숨겨 그대로 둔다
    const picked = d.selection?.kind === 'outline' || d.selection?.kind === 'node';
    const canHide = canHideSelection(d, d.selection);
    const anyHidden = d.hiddenNodes.size > 0 || d.hiddenOutline.size > 0;
    // 555차: 바깥 그룹에 바로 든 형상만 숨긴 분리(형제가 없는 안쪽 그룹)는 숨긴 노드가 없다 — 고른 것을 지워도 「분리 풀기」가 남게
    if (picked || anyHidden || this.host.isolated) {
      const act = (label: string, ico: string, title: string, run: () => void, on = false): HTMLButtonElement => {
        // data-key: 분리 버튼은 누르면 이름이 바뀐다(다시 그려도 같은 버튼으로 — 151차).
        // 316차: 눌림 속성은 두지 않는다 — 이름(보이는 글)이 할 일을 따라가 켠 때 「분리 풀기, 눌림」으로 엇갈려 읽혔다(WCAG 4.1.2, APG 토글: 이름이 바뀌면 눌림 없이)
        const b = h('button', { class: `mini-btn${on ? ' on' : ''}`, 'data-key': ico, title, html: `${icon(ico, 14)}<span>${label}</span>` });
        b.addEventListener('click', run);
        return b;
      };
      lines.push(
        h(
          'div',
          { class: 'pbar foot-acts' },
          canHide ? act('숨기기', 'hide', '고른 것을 보기에서 숨깁니다(파일은 그대로)', () => this.host.hideSelection()) : null,
          picked || this.host.isolated
            ? act(
                this.host.isolated ? '분리 풀기' : '분리해서 보기',
                'isolate',
                // 풀이 원문은 누르기 전(할 일)과 눌린 뒤(지금 상태)로 나눈다(211차 — 한 원문이면 원문이 열쇠인 번역층이 지금 상태 꼴로만 옮겨
                // 누르기 전 풀이가 영어·일본어·독일어에서 「이미 고른 것만 보고 있음」으로 읽혔다, WCAG 2.4.6·3.3.2 — 210차 잠글 방향 줄 꼴)
                this.host.isolated ? '고른 것만 보입니다 — 다시 누르면 나머지도 전처럼 보입니다' : '고른 것만 보기 — 다시 누르면 나머지도 전처럼 보입니다',
                () => this.host.isolateSelection(),
                this.host.isolated,
              )
            : null,
          anyHidden ? act('모두 보이기', 'show', '숨긴 그룹·컴포넌트를 모두 다시 보입니다(태그는 그대로)', () => this.host.unhideAll()) : null,
        ),
      );
    }
    if (d.measure) {
      const m = d.measure;
      const mm = mmPerSceneUnit(d.scene.units);
      const axes = measureAxes(m, d.units, mm);
      // 330차(WCAG 3.1.4): 결과 줄의 약어 dx·dy·dz 풀이를 title로(글은 측정 도구 조각 — 측정 띠에도 달면 첫 화면 JS 여유 밖, 결정 거리)
      lines.push(h('div', {}, h('b', {}, `${measureText(m, d.units, mm)} `), axes ? h('span', { class: 'dim', title: this.host.measureTool?.axesNote }, axes) : null));
    } else if (this.host.measuring) lines.push(h('div', { class: 'dim' }, this.host.measureHint ?? '측정: 점을 누르세요 · Esc = 지우기, 한 번 더 = 끄기'));
    // 최근 측정(새것부터): 줄마다 복사, 모두 복사·기록 지우기. 줄은 목록으로 묶는다(156차 — 줄 수·차례를 읽고 같은 이름의 줄 복사 버튼이 그 줄 글과 한 칸)
    const log = this.host.measureLogList;
    if (log.length) {
      const mm = mmPerSceneUnit(d.scene.units);
      const rows = log.map((m, i) => {
        // data-key: 줄 버튼은 이름이 모두 같아 다시 그리면 첫 줄로 갔다 — 열쇠에 줄 차례(202차, 192차 측정 띠 기록과 같은 차례 줄로)
        // 316차: 설명은 그 줄 글(줄마다 이름이 같아 로터·음성 제어에서 가르지 못했다 — WCAG 2.4.6). id는 줄 차례(아래 띠는 하나)
        const b = h('button', { class: 'mini-btn ml-copy-btn', 'data-key': `ml-copy-${i}`, title: '이 결과 글 복사', 'aria-label': '이 결과 글 복사', 'aria-describedby': `ml-line-${i}`, html: icon('copy', 13) });
        b.addEventListener('click', () => this.host.copyMeasure(i));
        // "거리·각도"도 번역층이 옮긴다(값과 축 이름은 사전 틀이 그대로 끼운다 — 31차 전에는 다른 언어에서도 한국어로 남았다)
        return h('div', { class: 'ml-line' }, h('span', { id: `ml-line-${i}` }, measureLine(m, d.units, mm)), b);
      });
      const all = h('button', { class: 'mini-btn' }, '모두 복사');
      all.addEventListener('click', () => this.host.copyMeasure('all'));
      const clear = h('button', { class: 'mini-btn' }, '기록 지우기');
      clear.addEventListener('click', () => this.host.clearMeasureLog());
      lines.push(h('details', { class: 'measure-history', open: this.logOpen ? true : undefined }, h('summary', {}, `최근 측정 ${fmtCount(log.length)}개`), listRows(rows), h('div', { class: 'pbar' }, all, clear)));
      const det = lines[lines.length - 1] as HTMLDetailsElement;
      det.addEventListener('toggle', () => (this.logOpen = det.open));
    }
    f.hidden = !lines.length;
    // 251차: 같은 글 줄은 마디 그대로(putLive — 보이기 체크·펼침·찾기 입력·render의 둘째 그리기마다 같은 글을 새 마디로 넣어 거듭 읽혔다).
    // 버튼 줄·최근 측정(처리기)은 도우미가 늘 새로 넣고 그 뒤 줄도 새로 — 떼어진 버튼의 초점은 아래에서 되살린다
    putLive(f, ...lines);
    // 칸마다 열쇠(태그|data-key ?? aria-label ?? 글 — 번역층이 옮기기 전 원문, NC 137차 꼴. 띠에는 입력 칸이 없어 label 글 갈래는 없음)를 적고,
    // 초점이 띠 안이었으면 같은 열쇠의 첫 칸 → 반대 동작 → 3D 보기 가운데 처음 쓸 수 있는 곳으로(150차 차례 — 151차).
    // 지우기만 하면 떼어진 버튼의 초점이 문서로 빠져(focus fixup) 다음 Tab이 문서 처음부터였다
    const first = new Map<string, HTMLElement>();
    for (const el of f.querySelectorAll<HTMLElement>('button,summary')) {
      const k = `${el.localName}|${el.dataset.key ?? el.getAttribute('aria-label') ?? el.textContent}`;
      this.footKeys.set(el, k);
      if (!first.has(k)) first.set(k, el);
    }
    if (key) for (const el of [first.get(key), first.get(FOOT_BACK[key] ?? ''), this.host.view]) focusIfLost(el);
  }
}

/** 한 번에 쓰는 파일 단면 수(코어 MAX_SECTION_PLANES — doc.ts의 같은 값) */
const MAX_FILE_SECTIONS = MAX_SECTION_PLANES;

/** 고른 것 비교 열쇠 */
export function selKey(sel: Selection | null): string {
  if (!sel) return '';
  switch (sel.kind) {
    case 'outline':
      return `o:${sel.index}`;
    case 'node':
      return `n:${sel.index}`;
    case 'material':
      return `m:${sel.name}`;
    case 'face':
      return `f:${sel.item}:${sel.start}`;
    case 'edge':
      return `e:${sel.item}:${sel.seg}`;
    case 'definition':
      return `d:${sel.name}`;
    default:
      return `i:${sel.id}`;
  }
}
