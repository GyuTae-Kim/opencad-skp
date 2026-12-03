/**
 * 3D 보기 키보드 고르기(56차 — 코어 0.46.0 가상 커서·0.47.0 겹친 것 고르기 돌리기)와 줄자·각도기의 키보드 점 찍기(59차 — setMode·handleKey).
 *
 * - 줄자·각도기(59차): 화살표는 방향 잠금(SketchUp)이라 가상 커서는 3D 보기의 Enter로만 켠다. 켠 동안 화살표는 커서 옮기기(방향 잠금은 Shift,
 *   219차부터 X·Y·Z·L도 — 커서를 끈 동안의 →·←·↑·↓와 같은 길, 측정 도구 keyLock),
 *   Enter는 커서 자리에 측정 도구의 붙잡기로 점 찍기, Esc는 측정 도구가 지울 것이 먼저이고 없으면 커서 끄기(NC 56·57차와 같은 키).
 *   코어는 측정 모드 없이 고르기 모드(후보 돌리기 없음)로 켜고 알림의 커서 자리만 측정 도구(KeyMeasureHost)에 넘긴다 — 알림 글은 측정 도구가 만든다.
 *   125차: 켠 동안 Tab·Shift+Tab은 측정 도구가 커서 자리에 겹친 스냅 후보(둘 이상일 때만)를 돌리고(keyCycle — 124차 마우스 Tab과 같은 규칙), 돌리는 중 Esc는 돌리기만 푼다.
 *   127차: 키 밖의 변화(카메라·그리기 방식·숨김·단면 — 장면 탭 포함)로 커서 자리 추정이 바뀌면 측정 도구가 그 변화가 가라앉은 뒤 한 번 새 자리 글을 이 알림 칸에 쓴다(keyWatch).
 *   130차: 여기서 측정 도구 handleKey로 넘기는 키(Shift 잠금·풂, Esc 지우기 — 알림 글 없음)가 그 자리 추정을 바꿔도 측정 도구가 같은 길로 쓴다.
 *   고르기 도구 가상 커서는 코어 알림 그대로(코어는 카메라 멈춤·장면 길 뒤 알리지 않고 다시 구한다).
 * - 3D 보기에 초점이 있을 때 화살표로 가상 커서를 켜고 옮기며, Tab·Shift+Tab으로 커서 자리에 겹친 면·모서리(앞 면 뒤의 것까지 — 코어 pickCandidates 차례)를 돌리고
 *   Enter로 고른다. 둘째 이후 후보는 onPick의 e.cycle로 오고 앱은 펼친 단계 규칙을 건너뛰어 그것을 그대로 고른다(doc.ts selectionForPick).
 * - 후보 고르기 선택(PICK_CYCLE)은 앱 onPick 선택과 같다(앱은 반투명 너머·면만 고르기를 쓰지 않는다).
 *   59차: 코어 0.53.0 후보 묶음 열쇠(group — pickGroupKey)로 같은 고른 것이 될 후보를 하나로 센다(후보 한도·Tab 수·알림 수가 묶음 수 — 겹친 것 목록과 같다).
 *   63차: 코어 0.56.0 열쇠 둘째 인수(후보 차례)로 첫 후보(펼친 단계)와 둘째 이후(가장 안쪽)를 나눠 접힌 그룹 안 후보까지 묶는다.
 * - 알림 글: 코어 알림 틀 가운데 이 앱이 보일 수 있는 것(고르기 모드)만 네 언어 사전 열쇠(KEY_PICK_TEXT)로 옮겨 setKeyboardSnap({ messages })로 준다.
 *   한글이 없는 틀(pickItem '{0} {1}'·candidate '{0}: {1}'·order '{0} {1}/{2}'·point 'X {0}, Y {1}, Z {2}'·hintJoin)은 사전에 넣지 않는다 —
 *   사전의 {0} 틀은 화면 번역층이 모든 글에 맞춰 보므로 그런 틀은 아무 글이나 잡는다. 키 안내 틀은 이 앱 키(코어 기본 키)를 끼운 글로 둔다('옮기기 ←→↑↓' — 자리 없는 열쇠).
 *   240차: candidate는 측정 도구 자리 글과 같은 가상 커서 자리 글 틀 KEY_AT_TEXT(units.ts — 좌표 꼴까지 든 틀이라 아무 글이나 잡지 않는다)에서 옮겨 준다
 *   (이름 뒤 쌍점이 지금 언어 꼴 — 중국어 「：」, keyCandidateText).
 *   측정 모드 틀(첫 점·둘째 점·붙잡은 종류 등)은 이 앱이 코어 측정을 쓰지 않아 넣지 않는다(줄자·각도기 알림 글은 measure.ts KEY_MEASURE_TEXT).
 * - 고른 것 이름·좌표(63차 — 코어 0.56.0 pickName 후보 차례·formatNumber로 글 전체를 코어가 만든다): 코어는 그물 이름(재질 · 태그 묶음)을 끼우므로,
 *   이름은 앱이 그 후보를 Enter로 고를 때의 그룹·컴포넌트 이름(고른 것 설명의 첫 조각 — 파일 글은 그대로, 차례에 따라 첫째는 펼친 단계, 둘째부터 가장 안쪽),
 *   좌표는 모형 단위 글(formatLength — cm·피트 등)을 쓴다. 이름과 맞은 것 종류는 코어 pickItem 대신 종류마다 한글이 든 사전 틀(KEY_PICK_ITEM — 58차,
 *   언어마다 말 차례)로 잇는다(keyPickMessageFn). 글은 보이지 않는 알림 칸(role=status, 번역층 밖 — 이미 옮긴 글)에 넣는다.
 * - 그물 면 후보 표식(60차 — 코어 0.54.0 pickCycle.facePreview): 지금 후보가 그물 면이면 코어가 그 SketchUp 면(pickFaceRanges — 해석기 면 경계)을
 *   화면 덧그림에 강조 색으로 옅게 칠하고 테두리를 긋는다(깊이를 따지지 않는다 — 뒤 후보도 보인다). 줄자·각도기 방식은 후보 돌리기가 없어(pickCycle false) 그리지 않는다.
 * 코어 입구와 함께 받는다(core.ts loadViewerCore — 첫 화면 조각 밖).
 */
import type { IndexRange, KeyboardSnapAnnouncement, KeyPickCycleOptions, Pick3d, PickGroupKey, Viewer3d } from 'opencad-viewer3d';
import { KEY_SNAP_MESSAGES, formatKeySnapMessage, keySnapMessages, type KeySnapMessageFn, type KeySnapMessageKey, type KeySnapMessages } from 'opencad-viewer3d/keysnap';
import { selectionForPick, selectionParts, type SkpDoc } from './doc';
import { sayLive } from './flash';
import { mixText, uiText } from './i18n';
import { HELD_CALM_MS, isEditableTarget } from './keys';
import { selKey } from './panel';
import { KEY_AT_TEXT, formatLength, mmPerSceneUnit } from './units';

/** 가상 커서 고르기 후보 선택: 앱 onPick 선택과 같다(반투명 너머·면만 고르기 없음, 윤곽선은 코어 기본) */
export const PICK_CYCLE: KeyPickCycleOptions = { throughTranslucent: false, meshesOnly: false };

/** 잘린 면 후보의 묶음 열쇠(앱은 잘린 면을 고르지 않는다 — 고른 것 열쇠 selKey와 겹치지 않는 글) */
export const SECTION_GROUP = '§';

/**
 * 59차 코어 0.53.0 후보 묶음 열쇠(pickCandidates·pickCycle의 group): 후보를 그 차례에 앱이 고를 것의 열쇠(panel.ts selKey)로 묶는다.
 * 앱은 첫째 후보를 누르기와 같은 고르기(펼친 단계), 둘째부터 펼친 단계를 건너뛴 가장 안쪽 그룹·컴포넌트로 고른다(doc.ts selectionForPick의 cycle) —
 * 63차: 코어 0.56.0 둘째 인수 index(이 후보가 더해지면 들 차례 — 앞서 더한 후보 수)로 그 차례의 고르기를 그대로 열쇠로 쓴다. 59차는 차례를 몰라 두 고르기가 같은
 * 후보만 묶어 접힌 그룹 안 후보는 코어가 낱낱이 세고 목록이 같은 고른 것을 뺐다(촘촘한 자리에서 같은 그룹이 한도 16을 채웠다, Tab은 같은 그룹을 거듭 돌았다).
 * 첫 후보와 뒤 후보의 열쇠가 달라 첫 후보와 같은 안쪽 그룹의 뒤 후보(닫힌 몸의 뒷면 — 그 안쪽 그룹을 고르는 줄)도 그대로 남는다.
 * 잘린 면은 앱이 고르지 않으므로 하나로 묶는다(SECTION_GROUP)
 */
export function pickGroupKey(doc: () => SkpDoc | null): PickGroupKey {
  return (p, index = 0) => {
    const d = doc();
    if (!d) return null;
    if (p.section) return SECTION_GROUP;
    return selKey(selectionForPick(d, p, false, index > 0)) || null;
  };
}

/**
 * 60차 코어 0.54.0 그물 면 후보 표식의 면: 그물 면 후보가 든 SketchUp 면 하나의 삼각형 구간(해석기 meta.faceRuns — 면·모서리 방식으로 고를 때의 면:
 * 그 방식의 selectionForPick이 doc.ts faceOrEdgeSelection을 먼저 본다. 첫 화면 조각에서 이 조각으로 내보내는 이름을 늘리지 않게 이미 쓰는 함수로 묻는다).
 * 면 경계가 없는 그물(옛 장면)·잘린 면·선분·점은 null — 코어가 맞은 삼각형과 같은 평면으로 이어진 삼각형으로 어림한다(가상 커서는 그물 면만 묻는다)
 */
export function pickFaceRanges(d: SkpDoc | null, p: Pick3d): IndexRange[] | null {
  const s = d && selectionForPick({ ...d, pickMode: 'face' }, p);
  return s?.kind === 'face' ? [{ start: s.start, count: s.count }] : null;
}

/**
 * 코어 알림 틀 → 이 앱의 한국어 원문(네 언어 사전 열쇠). 선분 묶음은 SketchUp 모서리라 '모서리', 점 묶음은 보조점이다.
 * 키 안내는 코어 기본 키 그대로라 키를 끼운 글(자리 없는 열쇠 — 코어가 넘기는 키 글은 쓰지 않는다)
 */
export const KEY_PICK_TEXT = {
  start: '가상 커서를 켰습니다. {0}. {1}',
  end: '가상 커서를 껐습니다',
  only: '{0} (후보 하나)',
  noPick: '고를 것이 없습니다',
  picked: '골랐습니다: {0}',
  pickedNothing: '빈 곳을 골랐습니다',
  hintMove: '옮기기 ←→↑↓',
  hintNext: '후보 Tab',
  hintPick: '고르기 Enter',
  hintExit: '끄기 Esc',
  'pick.mesh': '면',
  'pick.line': '모서리',
  'pick.edge': '모서리',
  'pick.point': '보조점',
  'pick.section': '잘린 면',
} as const satisfies Partial<Record<KeySnapMessageKey, string>>;

/** 지금 언어의 알림 틀(tr = 사전 번역 — 한국어면 원문). 240차: 후보 글 틀(candidate)도 — keyCandidateText */
export function keyPickMessages(tr: (text: string) => string = uiText): Partial<Record<KeySnapMessageKey, string>> {
  const out: Partial<Record<KeySnapMessageKey, string>> = {};
  for (const [k, v] of Object.entries(KEY_PICK_TEXT)) out[k as KeySnapMessageKey] = tr(v);
  out.candidate = keyCandidateText(tr);
  return out;
}

/**
 * 240차: 후보 글 틀(코어 candidate '{0}: {1}' — 「종류(차례): 점 글」)의 지금 언어 꼴. 가상 커서 자리 글 틀 KEY_AT_TEXT의 좌표 꼴(코어 점 글과 같은
 * 'X {1}, Y {2}, Z {3}')을 점 글 자리 {1}로 둔다 — 이름 뒤 쌍점이 측정 도구 자리 글과 같다(중국어 「{0}：{1}」, 한국어는 코어 기본 틀 그대로).
 * 사전 값이 그 좌표 꼴로 끝나지 않으면 코어 기본 틀
 */
export function keyCandidateText(tr: (text: string) => string = uiText): string {
  const t = tr(KEY_AT_TEXT);
  const tail = 'X {1}, Y {2}, Z {3}';
  return t.startsWith('{0}') && t.endsWith(tail) ? `${t.slice(0, -tail.length)}{1}` : KEY_SNAP_MESSAGES.candidate;
}

/**
 * 알림의 "고른 것 이름 + 맞은 것 종류"(58차 — 말 차례를 언어마다 사전이 정한다: 'Face of {0}'·'{0}の面'·'{0}的面').
 * 코어 pickItem('{0} {1}' — "Group Wall Face"처럼 이름 뒤에 종류)은 한글이 없어 사전에 넣지 못하므로, 종류마다 자리 밖에 한글이 든 틀을 사전 열쇠로 둔다.
 * 겹친 것 목록 줄(picklist.ts)은 이름 · 종류 두 칸이라 이 틀을 쓰지 않는다
 */
export const KEY_PICK_ITEM = {
  mesh: '{0}의 면',
  line: '{0}의 모서리',
  edge: '{0}의 모서리',
  point: '{0}의 보조점',
  section: '{0}의 잘린 면',
} as const;
export type KeyPickItems = Record<keyof typeof KEY_PICK_ITEM, string>;

/** 지금 언어의 "이름 + 종류" 틀(tr = 사전 번역 — 한국어면 원문) */
export function keyPickItems(tr: (text: string) => string = uiText): KeyPickItems {
  const out = {} as KeyPickItems;
  for (const [k, v] of Object.entries(KEY_PICK_ITEM)) out[k as keyof KeyPickItems] = tr(v);
  return out;
}

/**
 * 고르기 모드 알림 틀(63차 — 코어 글 함수 messages로 말 차례까지 코어 글에 맡긴다): 틀은 keyPickMessages 그대로이고, "이름 + 종류"만 코어 pickItem('{0} {1}' — 이름 뒤에 종류) 대신
 * 사전의 말 차례 틀(KEY_PICK_ITEM)로 잇는다 — pick.* 열쇠는 종류 낱말 대신 그 말 차례 틀을 돌려주고, pickItem은 그 틀({1} 자리 값)에 이름({0})을 끼운다
 */
export function keyPickMessageFn(tr: (text: string) => string = uiText): KeySnapMessageFn {
  const M = keySnapMessages(keyPickMessages(tr));
  const items = keyPickItems(tr);
  return (key, values) => {
    if (key === 'pickItem') return formatKeySnapMessage(String(values[1]), [values[0]!]);
    if (key.startsWith('pick.')) return items[key.slice(5) as keyof KeyPickItems];
    return formatKeySnapMessage(M[key], values);
  };
}

/**
 * 캔버스가 받는 키(aria-keyshortcuts — 초점이 3D 보기에 올 때 보조 기술이 알리는 값이고 그때 커서는 늘 꺼져 있다). Tab과 219차 X·Y·Z·L은 커서가 켜진 동안만
 * 받는 키라 적지 않는다(220차 — 켠 동안의 키는 켤 때 알림 KEY_MEASURE_HINT·바로 가기 안내 창이 말한다)
 */
const KEY_SHORTCUTS = 'ArrowLeft ArrowRight ArrowUp ArrowDown Enter';

/**
 * 후보를 Enter로 고를 때의 그룹·컴포넌트 이름(고른 것 설명의 첫 조각, 지금 언어 — 파일 글은 그대로). cycle = 둘째 이후 후보(펼친 단계를 건너뛴다).
 * 면·모서리 방식은 면을 종류 글로 알리고 이름은 그 면을 품은 가장 안쪽 노드로
 */
export function keyPickName(d: SkpDoc, p: Pick3d, cycle: boolean): string {
  const parts = selectionParts(d, selectionForPick(d, p, d.pickMode === 'face' || cycle));
  // 첫 조각: joinMixed가 조각 사이에 넣은 ' · ' 앞(종류 이름 (정의))
  const i = parts.indexOf(' · ');
  return mixText(i < 0 ? parts : parts.slice(0, i)) || p.id;
}

/**
 * 키 대상이 화살표를 스스로 쓰는 곳(패널 목록·메뉴·장면 탭·패널 크기 손잡이·슬라이더 등 입력)의 고르개 — app.ts inList와 같다(시험이 맞춰 본다).
 * 첫 화면 조각이 함수를 내보내지 않게 이 조각에 따로 둔다(59차)
 */
export const LIST_TARGETS = '.panel, .menu, .scene-tabs, .resizer, .measure-log, input, select, [role="tree"], [role="listbox"]';
const inList = (t: EventTarget | null): boolean => !!t && typeof (t as Element).closest === 'function' && !!(t as Element).closest(LIST_TARGETS);

/**
 * 59차 줄자·각도기 가상 커서의 키 안내(커서를 켤 때 알림 끝 — 고르기의 후보 Tab·고르기 Enter 대신, 사전 열쇠).
 * 219차: 그동안 방향 잠금은 Shift(누르고 있으면 지금 방향)와 X·Y·Z·L(측정 도구 keyLock — 커서를 끈 동안의 →·←·↑·↓)
 */
export const KEY_MEASURE_HINT = ['옮기기 ←→↑↓', '찍기 Enter', '방향 잠금 Shift·X·Y·Z·L', '끄기 Esc'] as const;

/** 키보드 고르기 방식: 고르기 도구, 줄자·각도기(59차 — 가상 커서로 점 찍기), 끔 */
export type KeyPickMode = 'pick' | 'tape' | 'protractor' | null;

/**
 * 59차 줄자·각도기의 키보드 점 찍기를 맡는 측정 도구(measure.ts MeasureTool — 앱 붙잡기로 찍는다). 코어는 측정 모드 없이 고르기 모드로 켜고
 * (코어 측정을 쓰지 않는다 — 코어 README 0.46.0 "SKP: keyboardCursor의 자리로 제 고르기·붙잡기"), 알림의 커서 자리를 이 도구에 넘긴다
 */
export interface KeyMeasureHost {
  /** 측정 도구가 켜졌는지(줄자·각도기) */
  readonly active: boolean;
  /** 측정 도구 키(화살표 방향 잠금·Shift·Esc 지우기·안내 두기·지우기 — 다뤘으면 true) */
  handleKey(e: KeyboardEvent): boolean;
  /** 가상 커서를 켜거나 옮겼다(캔버스 CSS 좌표): 그 자리에서 추정하고 알림 글(지금 언어) */
  keyHover(x: number, y: number): string;
  /** 가상 커서를 껐다. keep이면 표식을 그 자리에 둔다(초점이 측정값 칸 등으로 갔을 때 — 친 길이의 방향) */
  keyEnd(keep: boolean): void;
  /** Enter: 커서 자리에 점을 찍고 알림 글(shift = Shift+Enter — 각도기 평면 고정) */
  keyPlace(shift: boolean): string;
  /**
   * 125차 Tab·Shift+Tab·Esc(커서가 켜진 동안 먼저 묻는다): 커서 자리에 겹친 스냅 후보가 둘 이상이면 다음·앞 후보를 보이고, 돌리는 중 Esc는 돌리기만 푼다.
   * 받았으면 알림 글(기본 동작은 측정 도구가 막는다), 아니면 null(Tab은 초점 이동, Esc는 예전 차례)
   */
  keyCycle(e: KeyboardEvent): string | null;
  /**
   * 219차 X·Y·Z·L(커서가 켜진 동안 묻는다 — 그동안 화살표는 커서 옮기기라 커서를 끈 동안의 →·←·↑·↓ 방향 잠금을 이 키로): 받았으면 알림 글
   * (바뀐 것이 없으면 빈 글 — 알리지 않는다, 기본 동작은 측정 도구가 막는다), 아니면 null(예전 길). 없는 측정 도구는 예전 길
   */
  keyLock?(e: KeyboardEvent): string | null;
  /**
   * 127차: 키 밖의 변화(카메라·그리기 방식·숨김·단면) 뒤 가라앉은 커서 자리 글을 넘길 곳(줄자·각도기 방식으로 켤 때 알림 칸 쓰기, 고르기·끔이면 null).
   * 측정 도구가 정한 때(변화가 가라앉은 뒤 한 번, 들은 글과 다를 때만)에 부른다 — 없는 측정 도구는 키 때만 알린다
   */
  keyWatch?(say: ((text: string) => void) | null): void;
}

/** 59차 측정 도구를 가진 앱(app.ts App — 측정 도구 조각을 받기 전에는 measureTool null) */
export interface KeyPickApp {
  readonly measureTool: KeyMeasureHost | null;
}

export class KeyPick {
  private mode: KeyPickMode = null;
  private readonly live: HTMLElement;

  /** app = 줄자·각도기 키보드 점 찍기의 측정 도구를 가진 앱(59차 — 주지 않으면 고르기 도구만) */
  constructor(
    private readonly v: Viewer3d,
    host: HTMLElement,
    private readonly doc: () => SkpDoc | null,
    private readonly app: KeyPickApp = { measureTool: null },
  ) {
    // 보이지 않는 알림 칸: 화면 읽기 프로그램만 읽는다(이미 옮긴 글이라 번역층 밖)
    const el = document.createElement('div');
    el.className = 'kp-live';
    el.setAttribute('role', 'status');
    el.setAttribute('data-i18n-skip', '');
    el.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
    host.append(el);
    this.live = el;
  }

  /** 고르기 도구로 켜졌는지 */
  get enabled(): boolean {
    return this.mode === 'pick';
  }

  /** 마지막 알림 글(시험·상태 보내기) */
  get text(): string {
    return this.live.textContent ?? '';
  }

  /**
   * 알림 칸에 글 넣기(222차 — flash.ts sayLive): again은 사용자가 같은 동작을 거듭한 때(같은 자리 Enter — 줄자·각도기 찍기, 고르기 도구 'commit',
   * 223차: 3D 보기 끝에 닿아 옮겨지지 않은 화살표, 고르기 도구 Tab 'cycle', 224차: 켜기 'start' — 도구를 바꿔 알림 없이 끈 뒤 같은 자리로 다시 켬)만 —
   * 같은 글이면 한 프레임 비웠다 다시 넣어 다시 읽힌다. 앱·코어가 스스로 넣는 글(가라앉은 자리 글·언어 바꿈·끄기)은 같아도 그대로
   */
  private write(text: string, again = false): void {
    const el = this.live;
    clearTimeout(this.calm);
    // 294차(키를 누르고 있을 때 — WCAG 4.1.3 알림 홍수): 누른 채 되풀이(화살표·Tab — 1초에 약 30번)의 자리 글은 알림을 끈 채(aria-live off) 넣고,
    // 되풀이가 멈추면(HELD_CALM_MS — 떼지 못한 채 창이 초점을 잃어도) 켜고 마디를 다시 붙여 마지막 자리를 한 번 알린다(끝에 닿은 거듭도 그때 한 번).
    // 전에는 되풀이마다 글을 바꾸거나 같은 글을 비웠다 다시 넣어 읽는 줄이 쌓였다(291차 표 L10). 한 번 누름은 예전 그대로 곧바로
    if (this.held && text) {
      el.setAttribute('aria-live', 'off');
      sayLive(el, text);
      this.calm = setTimeout(() => {
        el.removeAttribute('aria-live');
        el.replaceChildren(...el.childNodes);
      }, HELD_CALM_MS);
      return;
    }
    el.removeAttribute('aria-live');
    sayLive(el, text, again);
  }

  /** 294차: 마지막 키가 누른 채 되풀이였는지(handleKey가 적는다)와 되풀이가 멈춘 뒤 알릴 시계 */
  private held = false;
  private calm: ReturnType<typeof setTimeout> | undefined;

  /** 223차: 앞 알림의 커서 자리(켜기·옮기기에 적고 끄면 지운다 — 'x,y') */
  private at: string | null = null;

  /**
   * 223차: 화살표가 3D 보기 끝에 닿아 커서가 옮겨지지 않았는지(코어는 자리를 끝에 맞추고도 같은 자리로 'move'를 알린다 — 같은 글).
   * 한 걸음은 5·50화소라 자리가 그대로인 'move'는 끝에 닿은 때뿐이다. 옮겨진 화살표는 글이 같아도 다시 알리지 않는다(사용자 거듭이 아님)
   */
  private stuck(a: KeyboardSnapAnnouncement): boolean {
    const at = a.reason === 'end' ? null : `${a.x},${a.y}`;
    const same = a.reason === 'move' && at === this.at;
    if (a.reason === 'start' || a.reason === 'move' || a.reason === 'end') this.at = at;
    return same;
  }

  /** 고르기 도구면 켜고(true) 끈다(false — 켜진 커서는 알리지 않고 끈다). 같으면 그대로 */
  set(on: boolean): void {
    this.setMode(on ? 'pick' : null);
  }

  /**
   * 방식 바꾸기(59차): 고르기 도구 'pick', 줄자·각도기 'tape'·'protractor'(측정 도구를 받은 뒤 — 없으면 끈다), 끄기 null.
   * 방식이 바뀌면 켜진 커서는 알리지 않고 끈다(다음 커서는 새 방식으로). 같으면 그대로
   */
  setMode(mode: KeyPickMode): void {
    if (mode && mode !== 'pick' && !this.app.measureTool) mode = null;
    if (mode === this.mode) return;
    if (this.mode && mode) this.v.setKeyboardSnap(false);
    this.mode = mode;
    this.apply();
  }

  /**
   * 앱 도구 막대에 맞추기(59차): measure = 앱의 측정 방식(받는 중인 도구 포함). 측정 도구가 켜졌으면 줄자·각도기 방식,
   * 받는 중이면 끄고, 측정이 아니면 고르기 도구
   */
  follow(measure: 'tape' | 'protractor' | null): void {
    this.setMode(!measure ? 'pick' : this.app.measureTool?.active ? measure : null);
    // 310차: 앱은 걷기를 켜고 끌 때(문서를 바꿔 걷기가 끝날 때도) 도구 막대를 맞추며 여기를 부른다 — 캔버스 aria-keyshortcuts를 걷기에 맞춘다
    this.aria();
  }

  /**
   * 310차: 캔버스 aria-keyshortcuts(KEY_SHORTCUTS)는 가상 커서를 켤 수 있을 때만 — 방식이 있고 걷지 않을 때. 걷는 동안 코어는 가상 커서 키를 받지 않아
   * (keyboardKey — 걷기면 커서를 끄고 넘긴다: 화살표는 걷기·돌기, Enter는 아무 일도 하지 않음) 적힌 Enter가 듣지 않았다. 같은 값이면 건드리지 않는다
   */
  private aria(): void {
    const cv = this.v.canvas;
    const want = this.mode && this.v.navigation !== 'walk' ? KEY_SHORTCUTS : null;
    if (cv.getAttribute('aria-keyshortcuts') === want) return;
    if (want) cv.setAttribute('aria-keyshortcuts', want);
    else cv.removeAttribute('aria-keyshortcuts');
  }

  /**
   * 화면 언어를 바꿨으면 새 언어 틀로(켜진 커서는 그 자리를 다시 구한다).
   * 216차: 알림 칸에 앞 언어로 넣은 마지막 글은 비운다 — 번역층 밖 칸이고 코어는 틀만 바꾸면 다시 알리지 않아, 화면 읽기 프로그램의 읽기 모드가 앞 언어 글을 읽었다
   * (WCAG 3.1.2·4.1.3 — 빈 글은 알리지 않는다, 다음 키가 새 언어로 알린다)
   */
  relocalize(): void {
    this.write('');
    if (this.mode) this.apply();
  }

  /**
   * 측정 도구를 켠 동안의 창 키(app.ts 캡처 단계 — 입력 칸의 키는 받지 않는다): 측정 도구 키와 59차 가상 커서 점 찍기. 다뤘으면 true(앱은 전파를 막는다).
   * - 가상 커서가 켜진 동안: 3D 보기의 Enter는 커서 자리에 점 찍기, 화살표는 코어로 넘겨 커서 옮기기(그동안 방향 잠금은 Shift와 219차 X·Y·Z·L — 측정 도구 몫, keyLock이 받으면 그 글),
   *   Tab·Shift+Tab은 측정 도구가 받으면(커서 자리 스냅 후보 둘 이상 — 125차 keyCycle) 후보 돌리기와 그 알림, 아니면 초점 이동,
   *   Esc는 Tab으로 돌리는 중이면 돌리기만 풀기(125차), 아니면 측정 도구가 지울 것(점·결과)이 먼저, 없으면 커서 끄기
   * - 그 밖: 측정 도구 키(handleKey — SketchUp 화살표 방향 잠금 등). 화살표는 초점이 그것을 스스로 쓰는 곳(LIST_TARGETS — 목록·메뉴·슬라이더)이면 그쪽 것이고,
   *   도구가 다루지 않은 화살표도 코어로 보내지 않는다(커서는 Enter로만 켠다 — NC 56차와 같다)
   */
  handleKey(e: KeyboardEvent): boolean {
    // 294차: 앱 창 키가 코어(가상 커서 옮기기·후보 돌리기)보다 먼저 이리로 넘기므로 여기서 되풀이를 적는다(그 키의 알림 글이 write로 온다)
    this.held = e.repeat;
    const h = this.app.measureTool;
    if (!h?.active || isEditableTarget(e.target)) return false;
    const arrow = e.key.startsWith('Arrow');
    const list = inList(e.target);
    const on = !!this.mode && this.mode !== 'pick';
    if (on && !list && this.v.keyboardCursor) {
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && e.target === this.v.canvas) {
        e.preventDefault();
        // 222차: 같은 자리 Enter 거듭(찍을 점이 없음·같은 점)은 같은 글 — 다시 알린다
        this.write(h.keyPlace(e.shiftKey), true);
        return true;
      }
      if (arrow) return this.v.handleKey(e);
      // 125차: Tab·Shift+Tab(커서 자리 스냅 후보 돌리기)·돌리는 중 Esc(돌리기만 풀기)는 측정 도구가 먼저 — 받으면 그 글을 알린다(코어는 pickCycle false라 Tab을 넘긴다)
      if (e.key === 'Tab' || e.key === 'Escape') {
        const t = h.keyCycle(e);
        if (t !== null) {
          this.write(t);
          return true;
        }
      }
      if (e.key === 'Escape') return h.handleKey(e) || this.v.handleKey(e);
      // 219차: X·Y·Z·L 방향 잠금(측정 도구 keyLock — 받으면 그 글을 알리고, 바뀐 것이 없는 빈 글이면 알림 칸 그대로)
      const lt = h.keyLock?.(e) ?? null;
      if (lt !== null) {
        if (lt) this.write(lt);
        return true;
      }
    }
    if (arrow && list) return false;
    return h.handleKey(e) || (arrow && on);
  }

  /** 가상 커서의 화면 자리(client 좌표 — 키보드로 고른 자리의 안내 고르기). 꺼져 있으면 null */
  clientPoint(): { x: number; y: number } | null {
    const c = this.v.keyboardCursor;
    if (!c) return null;
    const r = this.v.canvas.getBoundingClientRect();
    return { x: r.left + c.x, y: r.top + c.y };
  }

  private apply(): void {
    // 127차: 줄자·각도기면 키 밖의 변화 뒤 가라앉은 커서 자리 글을 측정 도구가 이 알림 칸에 쓰게 하고(코어 커서가 켜졌을 때만), 아니면 거둔다
    const say = (t: string): void => {
      if (this.v.keyboardCursor) this.write(t);
    };
    this.app.measureTool?.keyWatch?.(this.mode && this.mode !== 'pick' ? say : null);
    if (!this.mode) {
      this.v.setKeyboardSnap(false);
      this.aria();
      this.write('');
      return;
    }
    if (this.mode === 'pick') {
      // 60차: 지금 후보가 그물 면이면 그 SketchUp 면을 화면 덧그림에 표식(코어 0.54.0 facePreview — 선분·보조점 후보는 0.47.0부터 코어가 그린다)
      const pickCycle = { ...PICK_CYCLE, group: pickGroupKey(this.doc), facePreview: true, faceRanges: (p: Pick3d) => pickFaceRanges(this.doc(), p) };
      // 63차: 글 전체를 코어가 만든다 — 이름은 그 차례의 앱 이름, 좌표는 모형 단위 글, 말 차례는 글 함수(문서가 없으면 코어 글)
      this.v.setKeyboardSnap({
        pickCycle,
        messages: keyPickMessageFn(),
        pickName: (p, index = 0) => {
          const d = this.doc();
          return d && keyPickName(d, p, index > 0);
        },
        formatNumber: (v) => {
          const d = this.doc();
          return d && formatLength(v * mmPerSceneUnit(d.scene.units), d.units);
        },
        // 222차: 같은 후보를 Enter로 거듭 고른 것('commit')만 같은 글이면 다시 알린다. 223차: 끝에 닿아 옮겨지지 않은 화살표('move' — stuck)와
        // Tab·Shift+Tab('cycle' — 후보 하나·없는 자리면 같은 글, 둘 이상이면 차례가 바뀌어 늘 다른 글)도. 224차: 켜기('start' — 코어는 키로만 켠다,
        // 도구를 바꿔 알림 없이 끈 뒤 같은 가운데로 다시 켜면 칸에 남은 앞 켜기 글과 같다)도
        announce: (a) => this.write(a.text, this.stuck(a) || a.reason === 'start' || a.reason === 'commit' || a.reason === 'cycle'),
      });
    } else {
      // 줄자·각도기: 코어는 고르기 모드(후보 돌리기 없음 — 코어는 Tab을 넘긴다), 자리만 받아 측정 도구가 추정한다(Tab 후보 돌리기도 측정 도구 — 125차 handleKey)
      const messages = keyPickMessages();
      const M = keySnapMessages(messages);
      const hint = KEY_MEASURE_HINT.map((t) => uiText(t)).join(M.hintJoin);
      this.v.setKeyboardSnap({ pickCycle: false, messages, announce: (a) => this.sayMeasure(a, M, hint) });
    }
    this.aria();
  }

  /** 줄자·각도기 알림: 커서를 켜고 옮길 때마다 측정 도구의 그 자리 추정 글, 끌 때 끈 글(Enter 찍기는 handleKey가 알린다) */
  private sayMeasure(a: KeyboardSnapAnnouncement, M: KeySnapMessages, hint: string): void {
    const h = this.app.measureTool;
    if (!h) return;
    // 223차: 끝에 닿아 옮겨지지 않은 화살표는 같은 자리 추정 글 — 다시 알린다(stuck — 끄면 자리를 지운다).
    // 224차: 켜기도(도구를 바꿔 알림 없이 끈 뒤 같은 가운데로 켜면 앞 켜기 글과 같다 — 줄자·각도기 키 안내는 같음)
    const again = this.stuck(a) || a.reason === 'start';
    if (a.reason === 'end') {
      // 초점이 측정값 칸 등으로 갔으면(그 칸에 친 길이의 방향) 표식을 그 자리에 둔다 — Esc·포인터로 끄면 거둔다
      h.keyEnd(document.activeElement !== this.v.canvas);
      this.write(M.end);
      return;
    }
    const body = h.keyHover(a.x, a.y);
    this.write(a.reason === 'start' ? formatKeySnapMessage(M.start, [body, hint]) : body, again);
  }
}
