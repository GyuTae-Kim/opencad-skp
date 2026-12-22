/**
 * 창 키 → 할 일(순수 함수). F·1~7·Esc(측정 지우기)는 뷰어 규칙(Viewer3d.handleKey)에 넘기고,
 * 앱은 입력 칸 걸러내기·F7 격자·Ctrl/⌘+O 열기·Esc 차례(취소 → 측정 지우기 → 측정 끄기 → 고른 것 지우기)를 맡는다.
 * 창 캡처 단계에서 받으므로 캔버스에 초점이 없어도(단추 등) 같은 키가 뷰어로 간다.
 */
// 숫자 키 → 표준 뷰 표는 코어의 작은 viewkeys 모듈에서(0.10.0 camera, 코어 0.54.0부터 viewkeys — 코어 입구는 문서를 열 때 나눠 받으므로(core.ts)).
// 표준 뷰 메뉴 차례(VIEW_MENU)와 메뉴 항목(키 글자 안내 — 코어 viewKeyOf)은 318차부터 장면 카메라 조각(scenecam.ts viewMenu — 메뉴 끝 확대·축소와 함께, 첫 화면 JS 여유)
import { VIEW_KEYS } from 'opencad-viewer3d/viewkeys';

/**
 * grid = 격자 켜고 끄기, viewer = Viewer3d.handleKey에 넘기기, clearSelection = 고른 것 지우기,
 * measureOff = 측정 끄기(측정 점이 없을 때 Esc — 첫 Esc는 뷰어가 점을 지운다), cancelOpen = 여는 중인 파일 그만 열기, open = 열기 상자,
 * page = 이전·다음 장면(PageUp·PageDown), tape = 줄자 켜고 끄기(T), walkOff = 걷기 끝내기(걷는 중 지울 것이 없는 Esc),
 * help = 키보드 바로 가기 안내(?, 문서가 없어도)
 */
export type KeyAction =
  | { kind: 'grid' }
  | { kind: 'viewer' }
  | { kind: 'clearSelection' }
  | { kind: 'measureOff' }
  | { kind: 'cancelOpen' }
  | { kind: 'open' }
  | { kind: 'page'; delta: 1 | -1 }
  | { kind: 'tape' }
  | { kind: 'walkOff' }
  | { kind: 'help' };

export interface KeyInput {
  key: string;
  ctrl?: boolean;
  meta?: boolean;
  alt?: boolean;
  /** 351차: Shift — 열기(Ctrl/⌘+O)·격자(F7)는 Shift 없이만(Shift가 함께인 조합은 브라우저 몫) */
  shift?: boolean;
  /** 입력 칸·편집 가능한 곳에 초점 */
  editable?: boolean;
  /** 열린 문서가 있는지(해석 중이면 false) */
  hasDoc?: boolean;
  /** 지금 찍힌 측정 점 수(Viewer3d.measurePointCount) */
  measurePoints?: number;
  /** 측정 모드인지(Viewer3d.measureMode) */
  measureMode?: boolean;
  /** 파일을 여는(해석하는) 중인지 */
  busy?: boolean;
  /** 장면(페이지)이 있는지 — PageUp·PageDown으로 넘긴다 */
  hasPages?: boolean;
  /** 걷는 중인지(코어 걷기 — W·A·S·D·화살표·Q·E·PageUp·PageDown이 움직임) */
  walking?: boolean;
  /** 초점이 화살표·PageUp·PageDown을 스스로 쓰는 곳(패널 목록·메뉴·장면 탭·슬라이더)에 있는지 */
  inList?: boolean;
  /** 3D 보기 가상 커서(키보드 고르기 — 56차)가 켜져 있는지: Esc는 고른 것을 지우기 전에 커서를 끈다 */
  keyCursor?: boolean;
}

/** 목록·슬라이더가 스스로 쓰는 이동 키 */
const LIST_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End']);

/**
 * 키 하나 → 할 일(없으면 null).
 * Esc 차례(다른 두 OpenCAD 앱과 같게): 여는 중이면 취소 → 측정 점이 있으면 뷰어가 지움 → 측정 중이면 측정 끄기 → 고른 것 지우기.
 * 걷는 중이면 고른 것 대신 걷기 끝, 가상 커서(56차)가 켜져 있으면 고른 것 대신 뷰어가 커서를 끈다(키보드로 고른 것을 남긴 채 나간다).
 * 그래서 측정 중에는 Esc 두 번이면 측정이 꺼진다.
 */
export function keyAction(k: KeyInput): KeyAction | null {
  if (k.editable) return null;
  const mod = !!(k.ctrl || k.meta);
  // 351차(예약 단축키 감사 — NC 337 꼴): Shift가 함께면 열기가 아니다 — Chrome·Edge Ctrl+Shift+O 북마크 관리자·Firefox Ctrl/⌘+Shift+O 북마크 라이브러리(도움말은 Ctrl/⌘+O만).
  // Caps Lock의 Ctrl+O(key 'O', Shift 없음)는 그대로 열기
  if (mod && !k.alt && !k.shift && (k.key === 'o' || k.key === 'O')) return { kind: 'open' };
  if (k.key === 'Escape' && k.busy && !mod && !k.alt) return { kind: 'cancelOpen' };
  // ? = 바로 가기 안내(Shift+/ — 걷기 키와 겹치지 않는다). 501차: AltGr(윈도는 Ctrl+Alt 깃발)·Mac Option(Alt 깃발)으로 `?`를 치는 자판도 —
  // AltGr는 Shift처럼 글자를 고르는 수정 키(W3C UI Events key 값 §2.2 glyph modifier key)라 key가 이미 '?'다. Ctrl만·⌘가 함께면 그대로 거른다
  if (k.key === '?' && !k.meta && (k.alt || !k.ctrl)) return { kind: 'help' };
  if (!k.hasDoc) return null;
  if (mod || k.alt) return null;
  // 패널 목록·메뉴·슬라이더에 초점이 있으면 이동 키는 그쪽 것(걷기·장면 넘기기로 보내지 않는다)
  if (k.inList && LIST_KEYS.has(k.key)) return null;
  // 351차: Shift+F7은 격자가 아니다(Firefox 스타일 편집기 — 도움말은 F7만)
  if (k.key === 'F7' && !k.shift) return { kind: 'grid' };
  // 걷는 중 PageUp·PageDown은 위·아래로(장면 넘기기 대신)
  if (k.walking && (k.key === 'PageDown' || k.key === 'PageUp')) return { kind: 'viewer' };
  if (k.hasPages && (k.key === 'PageDown' || k.key === 'PageUp')) return { kind: 'page', delta: k.key === 'PageDown' ? 1 : -1 };
  // SketchUp 기본 키: T = 줄자
  if (k.key === 't' || k.key === 'T') return { kind: 'tape' };
  if (k.key === 'Escape') {
    if ((k.measurePoints ?? 0) > 0) return { kind: 'viewer' };
    if (k.measureMode) return { kind: 'measureOff' };
    if (k.walking) return { kind: 'walkOff' };
    if (k.keyCursor) return { kind: 'viewer' };
    return { kind: 'clearSelection' };
  }
  return { kind: 'viewer' };
}

/** 뷰어의 전체 보기(F)·표준 뷰(1~7) 키인지(수정 키 없이) — 앱이 그 전에 넓힌 시야각을 되돌린다 */
export function isViewKey(k: Pick<KeyInput, 'key' | 'ctrl' | 'meta' | 'alt'>): boolean {
  if (k.ctrl || k.meta || k.alt) return false;
  return k.key === 'f' || k.key === 'F' || Object.prototype.hasOwnProperty.call(VIEW_KEYS, k.key);
}

/**
 * 272차(키를 누르고 있을 때): 누른 채 되풀이(repeat — 운영 체제가 처음 약 0.5초 뒤 30 ms 안팎마다 다시 보낸다)를 앱 창 키(app.ts onKey)가 버릴 키.
 * 켜고 끄기(T 줄자·F7 격자, Enter·Space로 누르는 버튼·나무 줄 고르기·패널 가르개 크기 단계)와 한 번만 할 일(F 전체 보기·1~7 표준 뷰 카메라 옮김, Ctrl/⌘+O 고르기 창,
 * Esc 한 단계, 3D 보기 Enter의 가상 커서 켜기·찍기·고르기): 전에는 되풀이마다 다시 해 손을 뗀 때 켜짐이 되풀이 수에 달렸고, 카메라 옮김이 끝없이 다시 시작했고,
 * 창·칸을 닫은 Esc·Enter의 되풀이가 초점이 돌아간 3D 보기로 새어 측정 점을 지우거나 커서를 켰다. 화살표·PageUp·PageDown·Tab·되돌리기·걷기 키는 되풀이가 맞아 넣지 않는다
 */
export function onceKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  const k = e.key;
  return ['Escape', 'Enter', ' ', 'F7'].includes(k) || isViewKey({ key: k, ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey }) || (!e.altKey && (e.ctrlKey || e.metaKey ? /^o$/i : /^t$/i).test(k));
}

/**
 * 540차: 장면 탭 줄(.scene-tabs)이 스스로 쓰는 키인지 — ▶/■·탭의 Enter·Space(누름), 탭의 ←·→·Home·End(초점). 재생 중 이 키는 창 키(app.ts onKey)가 먼저 멈추지 않고
 * 그 누름이 멈춘다. 전에는 누르는 사이 줄을 새로 지어 ■의 Enter가 새 ▶를 눌러 곧 다시 재생했고(Enter로 멈출 수 없음), 탭의 Space·화살표는 떼어진 탭에 가 버려졌다
 */
export function sceneRowKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target'>): boolean {
  const on = e.key === 'Enter' || e.key === ' ' ? '.scene-play, .scene-tab' : ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) ? '.scene-tab' : '';
  return !!on && !e.ctrlKey && !e.metaKey && !e.altKey && !!(e.target as Element | null)?.closest?.(on);
}

/**
 * 294차(키를 누르고 있을 때 — 무거운 일): 누른 채 되풀이(repeat)가 멈췄다고 보는 때(ms). 운영 체제 되풀이는 30 ms 안팎마다라 이만큼 다음 되풀이가 없으면
 * 손을 뗀 것이다(떼지 못한 채 창이 초점을 잃어 keyup이 오지 않아도 시계는 돈다). 되풀이마다 하던 저장소 쓰기(가르개 크기·파일별 안내)와 알림 칸 글(가상 커서 자리)은 이때 한 번
 */
export const HELD_CALM_MS = 300;

/** 이벤트 대상이 글을 넣는 곳인지 */
export function isEditableTarget(t: EventTarget | null): boolean {
  if (!t || typeof (t as HTMLElement).tagName !== 'string') return false;
  const el = t as HTMLElement;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(type);
  }
  return !!el.isContentEditable;
}

/**
 * 265차(입력기·자판 배치): 앱 창 키(app.ts onKey)가 읽을 키 사건. 적힌 글자(key)가 라틴 밖 글자 하나(한글 ㄹ·かな は·키릴 а 등 — 한글·일본어·러시아어 자판을 켠 채)이거나
 * 입력기의 'Process'면 물리 키(code) KeyA~KeyZ의 라틴 글자(소문자)로 key만 바꾼 사건(다른 값·preventDefault·stopPropagation은 원래 사건)을, 아니면 그 사건을 돌려준다 —
 * T 줄자·F 전체 보기(코어 규칙에도 F로 넘김)·Ctrl/⌘+O 열기가 라틴 자판의 그 글자와 같은 일을 한다(전에는 아무 일도 하지 않았다). 라틴 자판(AZERTY·Dvorak)은 적힌 글자 그대로
 * (물리 자리로 읽으면 AZERTY의 A가 Q, ?(code KeyM)가 M이 된다). 측정 잠금 X·Y·Z·L(measure.ts lockKeyOf — 219차)과 같은 물리 키 대체
 */
export function latinKeyEvent(e: KeyboardEvent): KeyboardEvent {
  const k = (e.key === 'Process' || (/^\p{L}$/u.test(e.key) && !/\p{Script=Latin}/u.test(e.key))) && /^Key[A-Z]$/.test(e.code ?? '') ? e.code.slice(3).toLowerCase() : '';
  return !k ? e : new Proxy(e, { get: (t, p) => (p === 'key' ? k : ((v: unknown) => (typeof v === 'function' ? v.bind(t) : v))(Reflect.get(t, p))) });
}

/**
 * 265차: 입력기 조합 중 키인지 — isComposing, 또는 keyCode 229(Safari는 조합을 끝내는 Enter·Esc의 keydown에서 isComposing이 이미 false).
 * 글 칸은 이 키로 넣기·지우기·그만두기를 하지 않는다(조합을 끝내는 Esc는 입력기 몫 — 전에는 측정값 칸·구성 찾기 칸의 Esc가 쓰던 글을 버렸다)
 */
export function composing(e: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>): boolean {
  return e.isComposing || e.keyCode === 229;
}

/** 키 대상이 화살표·PageUp·PageDown을 스스로 쓰는 곳(패널 목록·메뉴·장면 탭·패널 크기 손잡이·슬라이더 등 입력)인지(app.ts 창 키 — keypick.ts LIST_TARGETS와 같은 고르개) */
export function inList(t: EventTarget | null, key = ''): boolean {
  const el = t as Element | null;
  if (!el || typeof el.closest !== 'function') return false;
  // 548차: 장면 탭 줄은 PageUp·PageDown을 스스로 쓰지 않는다 — 전에는 탭·▶를 누르고 나면 두 키가 아무 일도 하지 않았다(README는 이전·다음 장면)
  if (key.startsWith('Page') && el.closest('.scene-tabs')) return false;
  return !!el.closest('.panel, .menu, .scene-tabs, .resizer, .measure-log, input, select, [role="tree"], [role="listbox"]');
}

/**
 * 157차: 키 대상이 메뉴(role=menu — 공용 언어 고르기 메뉴 등) 안이고 그 메뉴가 스스로 쓰는 키(Esc·화살표·Home·End·PageUp·PageDown)인지.
 * 그러면 앱 창 키(app.ts onKey — 캡처)는 손대지 않는다: 언어 메뉴는 앱 목록 판정(inList)에 들지 않아, 걷는 중이면 화살표가 걷기·Esc가 걷기 끝,
 * 줄자·각도기를 켠 동안이면 화살표가 방향 잠금·Esc가 측정 지우기로 먼저 가 메뉴가 움직이지도 닫히지도 않았다. Tab·Enter는 그대로 앱 차례.
 * 158차: 대화 상자(role=dialog — 그림 저장 창) 안의 Esc(APG: 닫기)도 그 창 것 — inList는 Esc를 거르지 않아 줄자·각도기를 켠 동안 Esc가 창을 닫지 않고
 * 잰 결과를 지웠다(걷기 끝·고른 안내 풀기도 같음). 창 안의 이동 키는 메뉴가 아니므로 그대로(크기 radio는 이미 inList)
 * 164차: 메뉴 안의 글자·숫자·기호 키(인쇄되는 글자 하나 — Space·Shift 글자 포함)도 mod(Ctrl·⌘·Alt)가 없으면 그 메뉴 것(APG Menu: 글자는 그 글자로 시작하는 항목으로 —
 * 선택 사항이라 이 앱은 넣지 않음, 메뉴 밖 단축키로 보내지 않음). 앱 창 키가 F 전체 보기·1~7 표준 뷰·T 줄자·걷기 W·? 안내·측정값 칸 숫자로 가져가
 * 메뉴가 열린 채 뒤 3D 보기·도구가 바뀌었다(겹친 것 목록은 T에 떼어져 초점이 문서로). 조합 키(안내 되돌리기·열기·안내 고르기)는 메뉴가 쓰지 않는 명령 키라 앱 것
 * — 메뉴 것으로 돌리면 브라우저 기본 동작(Ctrl+O 파일 열기·Ctrl+A 글 모두 고르기)이 된다
 */
export function menuKey(t: EventTarget | null, key: string, mod = false): boolean {
  const el = t as Element | null;
  return (
    !!el &&
    typeof el.closest === 'function' &&
    (key === 'Escape' ? !!el.closest('[role="menu"],[role="dialog"]') : (LIST_KEYS.has(key) || (key.length === 1 && !mod)) && !!el.closest('[role="menu"]'))
  );
}

/**
 * 160차: 키 대상이 모달 대화 상자(aria-modal="true" — 바로 가기 안내) 안인지. 모달이 열린 동안 앱 창 키(app.ts onKey)는 상자 안의 키를 상자 몫으로 두고
 * (Esc 닫기·Tab 가두기·본문 굴리기), 상자 밖의 키는 뒤 3D 보기·위젯으로 보내지 않는다 — 상자가 뒤 문서를 inert로 만들지 않아(showModal 아님) 주소 막대에서 Tab으로
 * 들어오면 초점이 뒤 버튼·3D 보기 캔버스에 갈 수 있다. 그림 저장 창은 aria-modal=false(모달 아님 — 3D 보기를 그대로 쓰며 저장)라 들지 않는다.
 * 165차부터 상자가 열린 동안 뒤 문서를 inert로 두어(shortcuts.ts), 상자 밖 초점은 문서 몸(상자 제목을 누름)과 inert를 모르는 브라우저뿐이다
 */
export function inModal(t: EventTarget | null): boolean {
  const el = t as Element | null;
  return !!el && typeof el.closest === 'function' && !!el.closest('[aria-modal="true"]');
}

/** 178차: 앱 설정 「3D 보기 밖에서도 한 글자 단축키」를 기억하는 열쇠('0' = 끔) */
export const CHAR_KEYS_KEY = 'opencad-skp.charKeysAnywhere';

/**
 * 178차(WCAG 2.1.4 문자 키 단축키): 수정 키(Ctrl·⌘·Alt) 없이 글자·숫자·기호 하나로 되는 키(Shift 글자 ?·대문자, 한글 입력기 글자 포함 — 입력기가 받은 글자 키는 Process.
 * Space·Esc·Enter·화살표·F1~F12 등 이름 있는 키는 아님)이고 대상이 3D 보기(view — 캔버스와 감싸개) 밖인지. 앱 설정에서 그 항목을 끄면 앱 창 키(app.ts onKey)는 이 키를 받지 않는다:
 * 문서 몸·도구 막대·패널에 초점이 있을 때 친 글자(음성 입력이 친 글자 등)가 F 전체 보기·1~7 표준 뷰·T 줄자·? 안내·걷기·측정값 칸으로 가지 않는다.
 * 3D 보기 안은 그대로(코어도 캔버스에 초점이 있을 때만 키를 받는다 — Viewer3d keyboard 기본)
 */
export function charKeyOutside(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target'>, view: Element | null | undefined): boolean {
  const t = e.target as Node | null;
  return (e.key.length === 1 ? e.key !== ' ' : e.key === 'Process') && !e.ctrlKey && !e.metaKey && !e.altKey && !(view && t && typeof t.nodeType === 'number' && view.contains(t));
}

/** 기억한 「3D 보기 밖에서도 한 글자 단축키」(없거나 못 읽으면 켬 — 177차까지와 같음) */
export function loadCharKeysAnywhere(s: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return s?.getItem(CHAR_KEYS_KEY) !== '0';
  } catch {
    return true;
  }
}

export function storeCharKeysAnywhere(s: Pick<Storage, 'setItem'> | null, on: boolean): void {
  try {
    s?.setItem(CHAR_KEYS_KEY, on ? '1' : '0');
  } catch {
    /* 비공개 창 등 — 이번만 */
  }
}
