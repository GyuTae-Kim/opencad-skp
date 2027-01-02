// @vitest-environment jsdom
/**
 * 250차: 입력 칸 이름표·안내(WCAG 3.3.2 Labels or Instructions) — 사용자가 값을 넣는 칸마다 보이는 이름표나 안내가 있어야 한다.
 * (가) 칸 곁에 보이는 이름표(label·칸 곁 글·묶음 제목 legend)나 칸 안에 늘 보이는 글이면 통과 — 자리 글(placeholder)만이면 실패(치면 사라짐), 따로 단 이름만 있고 화면에 이름 글이 없으면 실패,
 * (나) 받는 꼴이 정해진 칸은 넣기 전에 그 꼴을 알 수 있음(보이는 글·title), (다) 꼭 넣어야 하는 칸은 그것이 보임(이 앱에는 없음 — required 0).
 * 셈 밖: 숨은 파일 고르기(버튼이 이름), 화면에 보이지 않는 코드용 칸(복사 칸), 읽기만 하는 칸, 번역층 안 고르개 글(칸이 아님), 코어 패키지 안 칸.
 * 감사 표(FIELD — 줄 번호는 .runtime/r250/progress.md 표)와 src의 입력 칸 자리(h('input'·'select'·'textarea')·createElement·contenteditable — 지시문 grep 꼴)를
 * 소스 글(주석 뺌 — keytrap249 꼴)로 대 보고, 표 밖에 새 자리가 생기면(없어지면) 실패한다. 줄마다 보이는 이름표·받는 꼴 안내의 근거를 소스 글로 본다.
 * 고친 것: 구성 찾기 칸은 자리 글만 보여(치면 사라짐) 같은 글을 보이는 이름표(label for)로 두고 자리 글·따로 단 이름을 뺐다 — 실제 패널에서 이름이 숨지 않은 이름표에서 오는지 본다.
 * 남긴 것: 단면 위치 막대(보이는 이름 글 없음 — 도구 막대 폭 설계라 고르지 않음, progress.md).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Panel, loadPanelTabs, type PanelHost } from '../../src/app/panel';
import { rowDoc } from './rowdoc';
import { decomment } from '../decomment';

beforeAll(async () => {
  // 구성 탭 몸통은 탭 몸통 조각(infotab.ts) — 패널을 그리기 전에 받아 둔다(ci-guard 5)
  await loadPanelTabs();
});
afterEach(() => {
  document.body.innerHTML = '';
});

// ───────────────────────── 감사 표 ─────────────────────────

/** (가) 판정: 통과 · 실패(고르지 않고 둠) · 고침(이번 차수) */
type Verdict = '통과' | '실패' | '고침';
/** 보이는 이름표의 꼴: 감싼 label · label for · 칸 곁 글(같은 줄 이름) · 없음 */
type Shown = 'label 감쌈' | 'label for' | '칸 곁 글' | '없음';
interface Row {
  what: string;
  /** 칸 갈래 */
  kind: string;
  /** 보이는 이름표 꼴 — 셈 밖이면 null */
  shown: Shown | null;
  /** (가) — 셈 밖이면 null */
  a: Verdict | null;
  /** (나) 받는 꼴이 정해진 칸이면 넣기 전에 보이는 안내 */
  format?: string;
  /** 셈 밖이면 까닭 */
  out?: string;
  /** 주석을 뺀 소스 글의 그 자리 줄 */
  code: RegExp;
}

/** progress.md 표 1~18줄(자리마다 한 줄 — 파일 안 원문 차례) */
const FIELD: Record<number, Row> = {
  1: { what: '단면 위치 막대', kind: 'range', shown: '없음', a: '실패', code: /^\s*const secRange = h\('input', \{ class: 'sec-range', type: 'range', / },
  2: { what: '시야각 막대(카메라 띠)', kind: 'range', shown: 'label 감쌈', a: '통과', code: /^\s*const fovRange = h\('input', \{ class: 'fov-range', type: 'range', / },
  3: { what: '파일 칸', kind: 'file', shown: null, a: null, out: '숨은 파일 고르기 — 열기 버튼이 이름', code: /^\s*const fileInput = h\('input', \{ type: 'file', .*hidden: true, 'aria-hidden': 'true', tabindex: '-1' \}\);$/ },
  4: { what: '긴 값 칸(전체 값 보기)', kind: 'textarea', shown: null, a: null, out: '읽기만 — 넣는 값 없음(같은 줄 열쇠 dt가 보임)', code: /^\s*const box = h\('textarea', \{ class: 'attr-full', readonly: true, / },
  5: { what: '복사 칸', kind: 'textarea', shown: null, a: null, out: '화면 밖 코드용 칸(복사 뒤 뗌)', code: /^\s*const ta = document\.createElement\('textarea'\);$/ },
  6: { what: '그림 저장 크기', kind: 'radio', shown: 'label 감쌈', a: '통과', code: /^\s*const input = h\('input', \{ type: 'radio', name: 'export-size' \}\);$/ },
  7: { what: '그림 저장 체크(배경 투명·글 넣기)', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const input = h\('input', \{ type: 'checkbox' \}\);$/ },
  8: { what: '번역층 SKIP 선택자', kind: '칸 아님', shown: null, a: null, out: '번역층 안 고르개 글', code: /^const SKIP = '.*\[contenteditable\]:not\(\[contenteditable="false"\]\), textarea, input, / },
  9: { what: '번역층 속성 옮기기 거르개', kind: '칸 아님', shown: null, a: null, out: '번역층 안 고르개 글', code: /^\s*if \(\(el\.matches\(SKIP\) && !el\.matches\('input, textarea, canvas, \[contenteditable\]'\)\) \|\| / },
  10: { what: '번역층 마디 훑기 거르개', kind: '칸 아님', shown: null, a: null, out: '번역층 안 고르개 글', code: /^\s*if \(node\.matches\(SKIP\)\) \{ if \(node\.matches\('input, textarea, canvas, \[contenteditable\]'\)\) element\(node\); return; \}$/ },
  11: { what: '윗단계 목록 줄 보이기 체크', kind: 'checkbox', shown: '칸 곁 글', a: '통과', code: /^\s*const cb = keep\(h\('input', \{ type: 'checkbox', 'data-outline': / },
  12: { what: '구성 찾기 칸', kind: 'search', shown: 'label for', a: '고침', code: /^\s*const input = h\('input', \{$/ },
  13: { what: '찾은 줄 보이기 체크', kind: 'checkbox', shown: '칸 곁 글', a: '통과', code: /^\s*const cb = keep\(h\('input', \{ type: 'checkbox', 'aria-label': mixText\(mix`\$\{nameText\(name\)\} 보이기`\), title: '보이기·숨기기' \}\), 'aria-label'\);$/ },
  14: { what: '나무 줄 보이기 체크', kind: 'checkbox', shown: '칸 곁 글', a: '통과', code: /^\s*const cb = h\('input', \{$/ },
  15: { what: '보기 켜기 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const cb = h\('input', \{ type: 'checkbox', 'aria-label': label \}\);$/ },
  16: { what: '태그 줄 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const cb = h\('input', \{ type: 'checkbox', 'data-tag': t\.name, / },
  17: { what: '태그 폴더 줄 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const cb = h\('input', \{ type: 'checkbox', 'data-folder': String\(i\), / },
  18: {
    what: '측정값 칸',
    kind: 'text',
    shown: 'label for',
    a: '통과',
    format: '길이 — 칸 안 지금 값(모형 단위 글), 각도 — 풀이 「각도(도, 경사 1:6)」·칸 안 지금 각도',
    code: /^\s*this\.input = h\('input', \{$/,
  },
  // 유입 ④-1: 처음 화면 「주소로 열기」 창의 파일 주소 칸 — 칸과 보이는 글 「파일 주소」를 감싼 label, 칸 아래 받는 꼴 안내(aria-describedby)
  19: {
    what: '파일 주소 칸(「주소로 열기」 창)',
    kind: 'url',
    shown: 'label 감쌈',
    a: '통과',
    format: '칸 아래 늘 보이는 안내 「GitHub 파일 주소도 됩니다」(aria-describedby) — https 주소·같은 사이트 상대 주소',
    code: /^\s*const input = h\('input', \{$/,
  },
  // 559차: 3D 파일 저장 창 — 그림 저장 창과 같은 감싼 label
  20: { what: '3D 파일 저장 형식·담을 것', kind: 'radio', shown: 'label 감쌈', a: '통과', code: /^\s*const input = h\('input', \{ type: 'radio', name \}\);$/ },
  21: { what: '3D 파일 저장 모서리 선', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const edgeBox = h\('input', \{ type: 'checkbox' \}\);$/ },
  // 560차: 켜진 단면이 있을 때만 보이는 칸
  22: { what: '3D 파일 저장 단면으로 자른 모양', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const cutBox = h\('input', \{ type: 'checkbox' \}\);$/ },
  // 561차: 견줄 SKP 고르기, 견주기 탭의 보일 것, 그림 저장 창의 축척·직접 넣기·종이(묶음 이름표 「인쇄 크기」 + 칸마다 이름, 칸 안에 지금 값이 보임)
  23: { what: '견줄 SKP 고르기(보이지 않음 — 단추가 부름)', kind: 'file', shown: null, a: null, out: '숨은 파일 고르기 — 「앞 판과 견주기…」 단추가 이름(고르면 뗌)', code: /^\s*const input = h\('input', \{ type: 'file', hidden: true, / },
  24: { what: '견주기 탭 보일 것 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const cb = h\('input', \{ type: 'checkbox', 'aria-label': label \}\);$/ },
  25: { what: '그림 저장 축척', kind: 'select', shown: '칸 곁 글', a: '통과', code: /^\s*private readonly scale = h\('select', / },
  26: { what: '그림 저장 축척 직접 넣기', kind: 'text', shown: '칸 곁 글', a: '통과', format: '칸 안 처음 값(1:25)과 아래 알림 글의 꼴 예시', code: /^\s*private readonly own = h\('input', / },
  27: { what: '그림 저장 종이', kind: 'select', shown: '칸 곁 글', a: '통과', code: /^\s*private readonly paper = h\('select', / },
  // 563차: 원처럼 그려진 다각형 바꾸기(저장 창·판 부품 탭), 판 부품 탭의 범위
  28: { what: '3D 파일 저장 원처럼 그려진 다각형', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const guessBox = h\('input', \{ type: 'checkbox' \}\);$/ },
  29: { what: '판 부품 탭 담을 것', kind: 'radio', shown: 'label 감쌈', a: '통과', code: /^\s*const radio = \(\): HTMLInputElement => h\('input', \{ type: 'radio', name: 'plates-scope' \}\);$/ },
  30: { what: '판 부품 탭 원처럼 그려진 다각형', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const check = \(\): HTMLInputElement => h\('input', \{ type: 'checkbox' \}\);$/ },
  // 565차: 재단 배치(569차: 묶음마다의 톱날 폭·여유와 남은 토막의 길이·폭·장수도 같은 자리가 만든다 — 토막 줄은 이름이 있는 묶음)
  31: { what: '재단 배치 원판 길이·폭·톱날 폭·가장자리 여유, 남은 토막 길이·폭·장수', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름 끝의 단위(mm·in)와 칸 안 처음 값', code: /^\s*const input = h\('input', \{ type: 'text', class: 'nest-input', / },
  32: { what: '재단 배치 90° 돌려도 됨', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const turn = h\('input', \{ type: 'checkbox' \}\);$/ },
  // 566차: 묶음마다의 원판 — 길이·폭은 31번 자리가 함께 만든다(묶음 이름은 legend)
  33: { what: '재단 배치 묶음의 90° 돌리기', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const turn = h\('select', \{ class: 'nest-input', / },
  // 568차: 부품마다 90° 돌리기 — label이 보이는 번호·이름·크기와 칸을 감싼다
  34: { what: '재단 배치 부품의 90° 돌리기', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input', / },
  // 574차: 옆면 재질 가운데 엣지로 셀 것
  37: { what: '옆면 재질과 엣지 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-edge': i \}\);$/ },
  // 575차: 고른 재질의 테이프 두께(재질의 이름은 묶음의 이름)
  38: { what: '엣지로 고른 재질의 테이프 두께', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름 끝의 단위(mm·in)와 칸 안 처음 값', code: /^\s*const input = h\('input', \{ type: 'text', class: 'nest-input', 'data-thick': i, / },
  // 578차: 다시 자를 부품만 앉히기 — label이 갈래의 이름과 개수, 칸을 감싼다
  39: { what: '다시 자를 부품만 앉히기의 갈래 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-recut': kind \}\);$/ },
  // 579차: 각재 자르기
  40: { what: '각재 자르기의 원재 길이·톱날 폭, 가진 토막의 길이·개수(581차)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름 끝의 단위(mm·in)와 칸 안 처음 값', code: /^\s*const input = h\('input', \{ type: 'text', class: 'nest-input', 'data-bar': id, / },
  // 583차: 변의 일부에만 있는 엣지 — label이 재질의 이름과 「그 변 모두」, 부품과 변, 칸을 감싼다
  41: { what: '변의 일부에만 있는 엣지를 「그 변 모두」로 정하는 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-whole': k \}\);$/ },
  // 571차: 이름표 인쇄
  35: { what: '이름표 인쇄 비울 칸·칸 수·너비·높이·사이', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름 끝의 단위(mm·in)와 칸 안 처음 값', code: /^\s*const input = h\('input', \{ type: 'text', class: 'nest-input', 'data-label': f, / },
  36: { what: '이름표 인쇄 종이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const paper = h\('select', \{ class: 'nest-input', 'data-label': 'paper' \}, / },
  // 588차 가공 도면
  42: { what: '가공 도면의 부품 번호', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 「비우면 모두」(꼴 예시 「1, 3~5」는 까닭 글에)', code: /^\s*const input = h\('input', \{ type: 'text', class: 'nest-input', 'data-draw': 'rows', / },
  43: { what: '가공 도면의 종이·재는 기준', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input', 'data-draw': name \}, / },
  // 589차 조립 그림
  45: { what: '조립 그림의 「부품 번호 보이기」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const num = h\('input', \{ type: 'checkbox', 'data-apart': 'numbers' \}\);$/ },
  46: { what: '조립 그림의 떨어뜨리기 막대', kind: 'range', shown: 'label 감쌈', a: '통과', code: /^\s*const range = h\('input', \{ type: 'range', class: 'apart-range', / },
  47: { what: '조립 그림의 종이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const paper = h\('select', \{ class: 'nest-input', 'data-apart': 'paper' \}, / },
  // 590차 조립 그림의 몇째와 치수 도면
  48: { what: '조립 그림의 「같은 부품은 몇째인지까지」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const each = h\('input', \{ type: 'checkbox', 'data-apart': 'each' \}\);$/ },
  49: { what: '치수 도면의 종이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const paper = h\('select', \{ class: 'nest-input', 'data-size': 'paper' \}, / },
  50: { what: '치수 도면의 앞으로 볼 쪽', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const front = h\('select', \{ class: 'nest-input', 'data-size': 'front' \}, / },
  51: { what: '치수 도면의 「가려진 선도 파선으로」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const under = h\('input', \{ type: 'checkbox', 'data-size': 'hidden' \}\);$/ },
  52: { what: '치수 도면의 「돌려 놓인 가구를 바로 놓고 그리기」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const align = h\('input', \{ type: 'checkbox', 'data-size': 'align' \}\);$/ },
  // 591차 작업 묶음
  53: { what: '작업 묶음에 넣을 것마다의 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const box = h\('input', \{ type: 'checkbox', 'data-pack': key \}\);$/ },
  54: { what: '작업 묶음의 「가공이 있는 부품만」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const only = h\('input', \{ type: 'checkbox', 'data-pack': 'worked' \}\);$/ },
  55: { what: '작업 묶음의 종이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const paper = h\('select', \{ class: 'nest-input', 'data-pack': 'paper' \}, / },
  56: { what: '작업 묶음의 가공 도면을 재는 기준', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const size = h\('select', \{ class: 'nest-input', 'data-pack': 'basis' \}, / },
  // 592차 가구마다
  57: { what: '치수 도면의 그릴 가구', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const which = h\('select', \{ class: 'nest-input', 'data-size': 'unit', / },
  58: { what: '조립 그림의 볼 가구', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const which = h\('select', \{ class: 'nest-input', 'data-apart': 'unit', / },
  59: { what: '작업 묶음의 「가구마다 나눠 넣기」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const split = h\('input', \{ type: 'checkbox', 'data-pack': 'split' \}\);$/ },
  60: { what: '작업 묶음에 넣을 가구 번호', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 「비우면 모두」(꼴 예시 「1, 3~5」는 까닭 글에)', code: /^\s*const asked = h\('input', \{ type: 'text', class: 'nest-input', 'data-pack': 'units', / },
  61: { what: '가구 나누기의 줄마다의 가구 번호', kind: 'text', shown: '칸 곁 글', a: '통과', format: '목록 위의 안내(같은 번호는 합침, 비우면 넣지 않음)와 칸 안 처음 값', code: /^\s*const input = h\('input', \{ type: 'text', inputmode: 'numeric', class: 'nest-input furn-no', / },
  // 593차 이름표의 가구
  62: { what: '이름표의 「가구 번호와 이름 넣기」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const on = h\('input', \{ type: 'checkbox', 'data-label': 'unit' \}\);$/ },
  63: { what: '이름표를 찍는 차례', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const by = h\('select', \{ class: 'nest-input', 'data-label': 'order' \}, / },
  // 595차 이미 자른 개수와 남은 부품
  64: { what: '이미 자른 개수 고치기의 번호마다의 개수', kind: 'text', shown: 'label 감쌈', a: '통과', format: '칸 안 처음 값(마지막으로 뽑은 개수)과 위의 안내', code: /^\s*const input = h\('input', \{ type: 'text', inputmode: 'numeric', class: 'nest-input', 'data-made': no, / },
  65: { what: '재료로 쓸 남은 부품의 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const box = h\('input', \{ type: 'checkbox', 'data-spare': key \}\);$/ },
  // 596차 철물 목록: 보이는 이름은 곁의 줄 단추이고(누르면 강조), 칸의 이름은 aria-label, 어느 줄인지는 aria-describedby
  66: { what: '철물로 셀 종류의 체크', kind: 'checkbox', shown: '칸 곁 글', a: '통과', code: /^\s*const box = h\('input', \{ type: 'checkbox', 'data-k': i, 'data-key': k\.key, 'data-what': 'on', 'aria-label': '철물로 셈', / },
  // 597차: 이름은 감싼 이름표, 어느 줄인지는 aria-describedby
  67: { what: '소품의 조각을 부품 목록에서도 빼는 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const box = h\('input', \{ type: 'checkbox', 'data-k': i, 'data-key': k\.key, 'data-what': 'prop', / },
  68: { what: '철물의 조각을 부품 목록에서 빼는 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const bare = h\('input', \{ type: 'checkbox' \}\);/ },
  // 598차 재료비 셈: 값의 칸은 모두 한 함수가 만들고, 부르는 쪽이 이름표로 감싼다. 어느 줄인지는 aria-describedby
  69: { what: '재료비 셈의 통화', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input', 'data-cost': 'currency' \}/ },
  70: { what: '재료비 셈의 값과 그 밖의 비용의 이름 · 금액', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름표의 단위(한 장 · 한 개 · 1 m)와, 읽지 못하면 까닭', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-cost': id, / },
  // 599차 재단 의뢰표: 고르는 칸과 글 칸은 저마다 한 함수가 만들고 이름표로 감싼다
  71: { what: '재단 의뢰표의 칸마다의 넣을 것과, 줄과 시트 · 적는 법', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-order': id \}, / },
  72: { what: '재단 의뢰표의 서식의 이름 · 머리 글 · 줄마다 적을 글 · 재질의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-order': id, / },
  73: { what: '재단 의뢰표의 「첫 줄에 머리 글 넣기」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const bare = h\('input', \{ type: 'checkbox', 'data-order': 'bare' \}\);$/ },
  74: { what: '재단 의뢰표의 서식', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input', 'data-order': 'form' \}, / },
  75: { what: '재단 의뢰표의 볼 시트', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = sheets\.length > 1 \? h\('select', \{ class: 'nest-input', 'data-order': 'sheet' \}, / },
  // 600차 업체 견본: 고르는 칸은 field()가, 체크는 줄이 이름표로 감싼다
  76: { what: '업체 견본의 시트', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const sheets = h\('select', \{ class: 'nest-input', 'data-order': 'sample-sheet' \}, / },
  77: { what: '업체 견본의 머리 줄', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const rows = h\('select', \{ class: 'nest-input', 'data-order': 'sample-row' \}, / },
  78: { what: '업체 견본의 「머리 글이 두 줄」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const two = h\('input', \{ type: 'checkbox', 'data-order': 'sample-two' \}\);$/ },
  // 600차 도면 한 벌: 고르는 칸과 글 칸은 저마다 한 함수가 만들고 이름표로 감싼다
  79: { what: '도면 한 벌의 종이 · 놓을 수 · 그림 · 방향', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-sheet': id \}, / },
  80: { what: '도면 한 벌의 건명 · 작성자 · 도면 이름 · 축척 직접 넣기', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-sheet': id, / },
  81: { what: '도면 한 벌에 넣을 장면 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const on = h\('input', \{ type: 'checkbox', 'data-sheet': `on-\$\{i\}` \}\);$/ },
  82: { what: '도면 한 벌의 장면마다의 축척', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const scale = h\('select', \{ class: 'nest-input', 'data-sheet': `scale-\$\{i\}` \}, / },
  83: { what: '도면 한 벌의 「첫 쪽에 도면 목록 넣기」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const front = h\('input', \{ type: 'checkbox', 'data-sheet': 'index' \}\);$/ },
  // 601차 작업장 화면
  84: { what: '작업장 화면의 이름표의 번호', kind: 'text', shown: 'label for', a: '통과', format: '이름표의 번호라고 적은 이름표와, 없는 번호면 까닭', code: /^\s*const input = h\('input', \{ type: 'text', inputmode: 'numeric', class: 'shop-input', id: 'shop-no', / },
  85: { what: '작업장의 「3D에는 남은 것만 보이기」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const only = h\('input', \{ type: 'checkbox', class: 'shop-hide' \}\);$/ },
  86: { what: '작업장의 3D에서 숨길 단계', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input shop-by' \}, / },
  // 602차 굳은 장의 빈 자리
  87: { what: '굳은 원재의 빈 자리에도 새 각재를 앉히기 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const box = h\('input', \{ type: 'checkbox', class: 'nest-fill' \}\);$/ },
  88: { what: '굳은 원판의 빈 자리에도 새 부품을 앉히기 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const box = h\('input', \{ type: 'checkbox', class: 'nest-fill' \}\);$/ },
  // 604차 만들기 전 점검
  91: { what: '만들기 전 점검의 문마다의 경첩 쪽(가구와 문의 이름, 읽은 경첩이 이름표에 든다)', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const el = h\('select', \{ class: 'nest-input' \}, \.\.\.WAYS\.map\(/ },
  92: { what: '만들기 전 점검의 한계와 문을 여는 각, 쓰는 두께, 처짐과 넘어짐에 쓸 값(618차 — 붙인 끝을 보는 법은 같은 줄의 고르는 칸)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름표의 단위(mm · in · °)와 처음 값', code: /^\s*const el = ends \? h\('select', \{ class: 'nest-input', 'data-check-field': k \}, .* : h\('input', \{ class: 'nest-input', type: 'text', inputmode: / },
  93: { what: '만들기 전 점검에서 볼 것', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const el = h\('input', \{ type: 'checkbox', 'data-check-on': k \}\);$/ },
  94: { what: '만들기 전 점검의 종이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const paper = h\('select', \{ class: 'nest-input', 'data-check-paper': '' \}, / },
  // 605차 견적서
  95: { what: '견적서의 글과 값(이름 · 재질 · 품값 · 이윤 · 시간 · 값 · 세율 · 받는 사람 · 업체)', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-quote': id, / },
  96: { what: '견적서의 고르는 칸(하나의 값 · 그림 · 부가세 · 끝수 · 견줄 견적)', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-quote': id, \.\.\.attrs \}/ },
  97: { what: '견적서의 연락처와 조건', kind: 'textarea', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('textarea', \{ class: 'nest-input', 'data-quote': id, / },
  98: { what: '견적에 넣을 가구(가구의 번호와 이름이 이름표다)', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const on = h\('input', \{ type: 'checkbox', 'data-quote': `on-\$\{i\}` \}\);$/ },
  99: { what: '견적서의 날짜', kind: 'date', shown: 'label 감쌈', a: '통과', code: /^\s*const day = h\('input', \{ type: 'date', class: 'nest-input', 'data-quote': 'date', / },
  100: { what: '달라진 것을 견적서에도 적기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const tell = h\('input', \{ type: 'checkbox', 'data-quote': 'tell' \}\);$/ },
  101: { what: '견적서의 종이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const size = h\('select', \{ class: 'nest-input', 'data-quote': 'paper' \}, / },
  // 609차 여러 현장 함께 재단
  110: { what: '앉히는 법', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const way = h\('select', \{ class: 'nest-input', 'data-pool': 'mode' \}, / },
  111: { what: '배치도와 부품표의 종이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const paper = h\('select', \{ class: 'nest-input', 'data-pool': 'paper' \}, / },
  112: { what: '현장의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const name = h\('input', \{ type: 'text', class: 'nest-input', 'data-pool': `site-\$\{job\.id\}`, / },
  113: { what: '벌 수', kind: 'text', shown: 'label 감쌈', a: '통과', format: '까닭 글이 1 이상의 정수라고 말한다', code: /^\s*const sets = h\('input', \{ type: 'text', inputmode: 'numeric', class: 'nest-input', / },
  114: { what: '급함', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const rush = h\('input', \{ type: 'checkbox', 'data-pool': `rush-\$\{job\.id\}` \}\);$/ },
  115: { what: '어느 판과 같은 판인지(판의 두께와 재질이 이름표다)', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input', 'data-pool': `same-\$\{lot\.id\}`, / },
  116: { what: '원판 한 장 값', kind: 'text', shown: 'label 감쌈', a: '통과', format: '까닭 글이 0이거나 0보다 큰 수라고 말한다', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-pool': `price-\$\{i\}`, / },
  // 610차 가진 재료와 발주
  117: { what: '고치면 바로 적는 칸(현장의 이름 · 사는 곳 · 품번 · 단위 · 여유 · 값 · 세어 본 수)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '까닭 글이 쓸 수 있는 수를 말한다', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-stock': id, autocomplete: 'off', autocapitalize: 'off', / },
  118: { what: '단추를 누를 때 읽는 칸(산 수 · 들고난 수)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '〃', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-stock': id, autocomplete: 'off', \.\.\.attrs, / },
  119: { what: '이 현장의 몫으로 잡아 두기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const mine = h\('input', \{ type: 'checkbox', 'data-stock': 'hold' \}\);$/ },
  120: { what: '장부의 재료', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input', 'data-stock': `link-\$\{id\}`, / },
  121: { what: '받을 날', kind: 'date', shown: 'label 감쌈', a: '통과', code: /^\s*const due = h\('input', \{ type: 'date', class: 'nest-input', 'data-stock': 'due', / },
  122: { what: '발주서의 종이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const paper = h\('select', \{ class: 'nest-input', 'data-stock': 'paper' \}, / },
  123: { what: '발주서에 값도 적기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const priced = h\('input', \{ type: 'checkbox', 'data-stock': 'priced' \}\);$/ },
  124: { what: '들어오고 나간 까닭', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const how = h\('select', \{ class: 'nest-input', 'data-stock': `why-\$\{x\.id\}` \}, / },
  125: { what: '더할 재료의 갈래', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const kind = h\('select', \{ class: 'nest-input', 'data-stock': 'add-kind' \}, / },
  126: { what: '더할 재료의 이름과 크기, 가진 것', kind: 'text', shown: 'label 감쌈', a: '통과', format: '까닭 글이 쓸 수 있는 길이와 수를 말한다', code: /^\s*const box = \(id: string, name: string\)[^=]*=> \{ const x = h\('input', \{ type: 'text', / },
  127: { what: '더할 재료가 남은 토막인지', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const off = h\('input', \{ type: 'checkbox', 'data-stock': 'add-off' \}\);$/ },
  // 611차 나란한 문짝의 무늬 잇기
  128: { what: '묶음의 무늬의 결 · 잇는 법 · 늘어놓는 법', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const s = h\('select', \{ class: 'nest-input', 'data-match': id, / },
  129: { what: '한 줄로 세울 때의 문짝 사이', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름표가 단위를, 까닭 글이 쓸 수 있는 길이를 말한다', code: /^\s*const gap = h\('input', \{ type: 'text', class: 'nest-input', inputmode: 'decimal', 'data-match': `gap-\$\{k\}`, / },
  130: { what: '묶음에 더할 부품 번호', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름표가 부품 번호라고 말하고, 없는 번호면 까닭', code: /^\s*const add = h\('input', \{ type: 'text', class: 'nest-input', 'data-match': `add-\$\{k\}`, / },
  // 612차 원판을 켜는 차례
  131: { what: '조기대의 가장 먼 자리 · 톱의 가장 긴 켜기 · 겹쳐 켤 장수', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름 끝의 단위(mm·in), 까닭 글이 쓸 수 있는 값과 비웠을 때를 말한다', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-saw': key, / },
  132: { what: '남는 토막도 가장자리 여유까지 걷기 · 배치도 인쇄, 이름표, 배치 CSV와 DXF에 차례 적기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-saw': key \}\);$/ },
  133: { what: '먼저 켤 쪽', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const first = h\('select', \{ class: 'nest-input', 'data-saw': 'first' \}, / },
  // 613차 굳은 원판의 남는 토막, 철물 구멍의 틀
  134: { what: '굳은 원판의 남는 토막부터 쓰기 · 토막마다 쓸지', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', class: cls \}\);$/ },
  135: { what: '왼쪽과 오른쪽이 따로 있음 · 늘어선 줄', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-sets': key \}\);$/ },
  136: { what: '본보기가 있는 부품 · 기준 변 · 다른 부품에 있는 짝 · 이 구멍에 다는 철물', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-sets': key, / },
  137: { what: '틀의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const name = h\('input', \{ type: 'text', class: 'nest-input', 'data-sets': `name-\$\{id\}`, / },
  138: { what: '틀의 구멍마다의 지름 · 깊이 · 변에서 · 변을 따라', kind: 'text', shown: '칸 곁 글', a: '통과', format: '이름의 끝에 단위(mm·in), 깊이는 비우면 뚫린 것이라고 머리 줄이 말한다', code: /^\s*const el = h\('input', \{ type: 'text', class: 'nest-input', 'data-sets': key, / },
  // 614차 크기를 바꾼 가구
  139: { what: '새 폭 · 높이 · 깊이와 칸마다의 새 너비, 집마다의 표', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm·in). 비우면 그대로라 지금 크기를 자리 글로 보인다. 표는 머리 줄이 이름과 단위를 말한다', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-size': key, / },
  140: { what: '나누는 법 · 늘릴 부품 · 구멍과 홈이 지킬 자리', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-size': key, / },
  141: { what: '크기를 바꿀 가구', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input', 'data-size': 'unit', / },
  142: { what: '3D 보기에 새 모양을 옅게 겹쳐 보기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const check = h\('input', \{ type: 'checkbox', 'data-size': 'ghost' \}\);$/ },
  // 615차 다보에 얹은 선반, 마감 바꿔 보기, 제안서
  143: { what: '얹은 선반을 가까운 구멍에 맞추기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-size': / },
  144: { what: '볼 안 · 무엇으로 바꿀지 · 부품의 갈래 · 3D 보기 · 통화 · 원판의 돌리기', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-finish': key, / },
  145: { what: '안의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const name = h\('input', \{ type: 'text', class: 'nest-input', 'data-finish': 'name', / },
  146: { what: '파일에 없는 재질의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const name = h\('input', \{ type: 'text', class: 'nest-input', 'data-finish': 'paint-name', / },
  147: { what: '새 재질의 색', kind: 'color', shown: 'label 감쌈', a: '통과', code: /^\s*const color = h\('input', \{ type: 'color', / },
  148: { what: '적어 둔 재질의 색', kind: 'color', shown: '칸 곁 글', a: '통과', code: /^\s*const tint = h\('input', \{ type: 'color', / },
  149: { what: '값을 넣지 않은 재료의 값', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 무엇의 값인지(「한 장 값」 등). 못 읽으면 쓸 수 있는 값을 오류 글로', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-finish': key, inputmode: 'decimal', / },
  150: { what: '안에서 고객이 낼 금액', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름이 비우면 셈한 것이라고 말한다. 못 읽으면 〃', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-finish': 'amount', / },
  151: { what: '제안서의 제목', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const title = h\('input', \{ type: 'text', class: 'nest-input', 'data-finish': 'pitch-title', / },
  152: { what: '제안서의 소개 글', kind: 'textarea', shown: 'label 감쌈', a: '통과', code: /^\s*const note = h\('textarea', / },
  153: { what: '넣을 안과 넣을 것', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const check = \(key: string, on: boolean, .*h\('input', \{ type: 'checkbox', 'data-finish': key \}\)/ },
  154: { what: '제안서의 종이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const paper = h\('select', \{ class: 'nest-input', 'data-finish': 'pitch-paper' \}/ },
  155: { what: '고객이 볼 재질의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-finish': `pitch-label-/ },
  // 616차 재질에 넣은 그림, 모은 현장의 무늬 묶음, 현장 벽에 맞추기
  156: { what: '넣은 그림이 덮는 폭과 높이', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위. 못 읽으면 까닭 글', code: /^\s*const el = h\('input', \{ type: 'text', class: 'nest-input', inputmode: 'decimal', 'data-finish': key, / },
  157: { what: '묶음을 고칠 현장', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input', 'data-pool': 'match-site', / },
  158: { what: '맞출 벽 · 기억한 벽 · 놓는 자리 · 필러의 판 · 무엇 · 어느 벽', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-fit': key, / },
  159: { what: '잰 길이(표의 칸은 머리 글, 그 밖은 감싼 이름 — 접근 이름에는 표의 이름과 줄 번호도)와 필러의 규칙', kind: 'text', shown: '칸 곁 글', a: '통과', format: '머리 글이나 이름의 끝에 단위. 못 읽으면 까닭 글', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-fit': key, / },
  160: { what: '잰 벽의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const name = h\('input', \{ type: 'text', class: 'nest-input', 'data-fit': 'name', / },
  161: { what: '더할 필러(양 끝 · 장 사이 · 천장 · 걸레받이)', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*\.\.\.TAKES\.map\(.*h\('input', \{ type: 'checkbox', 'data-fit': dash\('take', k\) \}\)/ },
  // 617차 우리 장으로 벽 채우기
  162: { what: '보관할 가구', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input', 'data-run': 'unit', / },
  163: { what: '장의 갈래와 문의 쪽, 재질, 기억한 벽, 무엇(감싼 이름), 줄마다의 장(표의 머리 글 — 접근 이름에는 줄의 이름과 번호도)', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-run': key, / },
  164: { what: '장의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-run': key, maxlength: / },
  165: { what: '길이(표의 칸은 머리 글, 그 밖은 감싼 이름 — 접근 이름에는 줄 번호나 쪽의 이름도)', kind: 'text', shown: '칸 곁 글', a: '통과', format: '머리 글이나 이름의 끝에 단위. 못 읽으면 까닭 글', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-run': key, autocomplete: / },
  166: { what: '더할 판(필러 · 걸레받이 · 상판)과 옆 벽도 함께 채우기(618차)', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const check = \(k: keyof Draft\['on'\] \| 'two', .*h\('input', \{ type: 'checkbox', 'data-run': `on-/ },
  167: { what: '나누는 법', kind: 'radio', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'radio', name: `run-\$\{key\}`, / },
  // 618차 처짐과 넘어짐, 옆 벽
  168: { what: '만들기 전 점검의 재질마다의 탄성 계수와 밀도(묶음의 이름이 재질)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름표의 단위(N/mm² · psi · kg/m³ · lb/ft³)', code: /^\s*const el = h\('input', \{ class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-mat': / },
  169: { what: '만들기 전 점검의 판마다 따로 넣는 무게(판의 이름이 이름표에 든다)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름표의 단위(kg · lb)', code: /^\s*const el = h\('input', \{ class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-shelf': / },
  170: { what: '줄마다의 좌우 뒤집기(표의 머리 글 — 접근 이름에는 줄의 이름과 번호도)', kind: 'checkbox', shown: '칸 곁 글', a: '통과', code: /^\s*const el = h\('input', \{ type: 'checkbox', 'data-run': `\$\{at\}-\$\{i\}-flip`, / },
  // 619차 몰린 무게, 이름표의 QR, 작업장에 더할 단계
  171: { what: '만들기 전 점검의 판마다 한 자리에 몰린 무게(묶음의 이름이 판)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름표의 단위(kg · lb)', code: /^\s*const heap = h\('input', \{ class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-heap': / },
  172: { what: '만들기 전 점검의 몰린 무게의 자리(〃)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름표의 단위(mm · in)', code: /^\s*const spot = h\('input', \{ class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-spot': / },
  173: { what: '이름표의 「QR 넣기」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const qr = h\('input', \{ type: 'checkbox', 'data-label': 'qr' \}\);$/ },
  174: { what: '작업장에 더할 단계의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const name = h\('input', \{ type: 'text', class: 'nest-input', 'data-stage': 'name', / },
  175: { what: '작업장에 더할 단계의 「엣지를 고른 부품만」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const edge = h\('input', \{ type: 'checkbox', 'data-stage': 'edge' \}\);$/ },
  // 620차: 공정 시간과 납기
  176: { what: '할 일을 볼 날', kind: 'select', shown: '칸 곁 글', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input', 'data-lead': 'day', / },
  177: { what: '공정마다의 시간과 자리, 사람 수, 요일과 날짜마다의 시간, 걸린 시간(접근 이름에는 공정의 이름도)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(분 · 시간)', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-lead': key, / },
  178: { what: '약속한 날 · 재료가 들어오는 날 · 시작하는 날', kind: 'date', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'date', class: 'nest-input', 'data-lead': key, / },
  179: { what: '하는 공정(묶음의 이름)', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const on = h\('input', \{ type: 'checkbox', 'data-lead': `on-/ },
  180: { what: '날짜마다 다른 시간의 처음 날과 마지막 날', kind: 'date', shown: 'label 감쌈', a: '통과', code: /^\s*const day = \(i: number, k: 0 \| 1, name: string\).*h\('input', \{ type: 'date', class: 'nest-input', 'data-lead': `off-/ },
  181: { what: '실제로 걸린 만큼 늘리거나 줄이기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const on = h\('input', \{ type: 'checkbox', 'data-lead': 'learn' \}\);$/ },
  182: { what: '일을 시작하는 시각', kind: 'time', shown: 'label 감쌈', a: '통과', code: /^\s*const open = h\('input', \{ type: 'time', class: 'nest-input', 'data-lead': 'open', / },
  183: { what: '현장의 차례', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-lead': 'order' \}/ },
  184: { what: '견적서의 「다 되는 날도 적기」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const ready = h\('input', \{ type: 'checkbox', 'data-quote': 'ready' \}\);$/ },
  // 621차: 다시 만들기
  185: { what: '다시 만든 날', kind: 'date', shown: 'label 감쌈', a: '통과', code: /^\s*const day = h\('input', \{ type: 'date', class: 'shop-input shop-day', id: 'redo-day', / },
  186: { what: '무늬를 이은 짝까지 함께 다시 만들기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const both = h\('input', \{ type: 'checkbox', 'data-redo': 'both' \}\);$/ },
  187: { what: '다시 살 철물과 그 수(수의 접근 이름은 따로)', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const \[on, n\] = \[h\('input', \{ type: 'checkbox', 'data-redo': `iron-/ },
  // 622차: 칠하기와 사이에 끼울 공정
  188: { what: '끼울 공정의 이름(묶음의 이름이 그 공정)', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const named = h\('input', \{ type: 'text', class: 'nest-input', 'data-lead': `\$\{r\.id\}-name`, / },
  189: { what: '어디에 끼우나(접근 이름에는 공정의 이름도)', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const after = h\('select', \{ class: 'nest-input', 'data-lead': `\$\{r\.id\}-after`, / },
  190: { what: '이 공정을 함, 「칠하기」에서 고른 부품만', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const tick = \(key: string, label: string, .*h\('input', \{ type: 'checkbox', 'data-lead': `\$\{r\.id\}-/ },
  191: { what: '칠할 재질 · 면 · 붙는 데도 칠하기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-paint': key \}\);$/ },
  192: { what: '도료의 횟수와 넓이, 버리는 몫, 통의 크기, 늘어놓을 자리(접근 이름에는 도료의 이름도)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(m² · % · L)', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: whole \? 'numeric' : 'decimal', class: 'nest-input', 'data-paint': key, / },
  193: { what: '칠할 가구', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const unit = h\('select', \{ class: 'nest-input', 'data-paint': 'unit' \}/ },
  194: { what: '부품마다 고치기(부품의 이름)', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-paint': `fix-/ },
  195: { what: '도료의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const name = h\('input', \{ type: 'text', class: 'nest-input', 'data-paint': `name-/ },
  // 623차: 문의 경첩과 쇼바
  196: { what: '경첩과 쇼바의 표의 수, 자리의 한계, 무게와 다는 수(표의 칸은 접근 이름이 줄 번호와 열 머리글)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · kg · kg·mm)', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: whole \? 'numeric' : 'decimal', class: 'nest-input', 'data-hinge': key, / },
  197: { what: '붙여넣을 표(바로 위의 글이 칸의 차례를 말한다)', kind: 'textarea', shown: '칸 곁 글', a: '통과', format: '칸의 차례와 나누는 글자', code: /^\s*const area = h\('textarea', \{ class: 'nest-input', rows: '3', 'data-hinge': / },
  198: { what: '쇼바의 이름(접근 이름이 줄 번호와 열 머리글)', kind: 'text', shown: '칸 곁 글', a: '통과', code: /^\s*const name = \(k: number\): HTMLElement => \{ const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-hinge': `stay-/ },
  199: { what: '쇼바의 값에 쓰는 높이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const high = h\('select', \{ class: 'nest-input', 'data-hinge': 'tall' \}/ },
  200: { what: '손잡이의 무게를 두 번 세기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const two = h\('input', \{ type: 'checkbox', 'data-hinge': 'twice' \}\);$/ },
  201: { what: '이 문의 쇼바', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const pick = h\('select', \{ class: 'nest-input', 'data-hinge': 'pick' \}/ },
  // 624차: 라우터 프로그램(칸을 만드는 도우미 셋)
  202: { what: '공구의 값, 잰 두께, 높이와 깊이, 다리와 겹의 크기', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · in · mm/분 · 번/분)', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: kind === 'count' \? 'numeric' : kind === 'long' \? 'text' : 'decimal', class: 'nest-input', 'data-route': key, / },
  203: { what: '일마다의 공구, 원점과 축, 남길 것, 프로그램의 꼴', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-route': key \}, / },
  204: { what: '앞뒤에 % 적기, 짧은 곧은 줄로 적기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-route': key \}\);$/ },
  // 625차: 콘센트와 전선 구멍, 서랍과 레일
  205: { what: '낼 판과 가구, 모양, 재는 끝', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-hole': key, / },
  206: { what: '구멍의 크기, 귀의 반지름, 두 끝에서의 거리', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · in)', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-hole': key, / },
  207: { what: '같은 판 모두에', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const all = h\('input', \{ type: 'checkbox', 'data-hole': key\('all'\), / },
  208: { what: '레일의 표의 수, 봐주는 폭과 처짐, 밀도와 무게(표의 칸은 접근 이름이 줄 번호와 열 머리글)', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · in · kg · lb)', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-rail': key, / },
  209: { what: '틈을 재는 데(표의 칸은 〃), 모든 서랍과 이 서랍에 쓸 레일', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-rail': key, / },
  210: { what: '레일의 이름(접근 이름이 줄 번호와 열 머리글)', kind: 'text', shown: '칸 곁 글', a: '통과', code: /^\s*const title = \(k: number\): HTMLElement => \{ const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-rail': `row-/ },
  211: { what: '표의 하중에 제 무게도 들어 있음', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const heavy = h\('input', \{ type: 'checkbox', 'data-rail': 'gross' \}\);$/ },
  212: { what: '붙여넣을 레일의 표(바로 위의 글이 칸의 차례를 말한다)', kind: 'textarea', shown: '칸 곁 글', a: '통과', format: '칸의 차례와 나누는 글자', code: /^\s*const area = h\('textarea', \{ class: 'nest-input', rows: '3', 'data-rail': 'paste', / },
  // 626차: 가구마다 확인
  213: { what: '인쇄에 낱낱의 말도 넣기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const each = h\('input', \{ type: 'checkbox', 'data-survey-each': '' \}\);$/ },
  // 627차: 상판을 나누고 잇기, 철물 목록의 나무 조각
  214: { what: '결의 쪽, 귀를 맞대는 법, 이음의 자리', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-top': key, / },
  215: { what: '원판과 이음의 한도, 이음의 자리', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · in · kg · lb)', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-top': key, / },
  216: { what: '이 상판을 나눔', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const on = h\('input', \{ type: 'checkbox', 'data-top': `\$\{n\}-on`, / },
  217: { what: '그래도 나눌 판', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const more = h\('select', \{ class: 'nest-input', 'data-top': 'other', / },
  218: { what: '철물이 아니라 나무 조각', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const box = h\('input', \{ type: 'checkbox', 'data-k': i, 'data-key': k\.key, 'data-what': 'wood', / },
  // 630차: 가구의 묶음에 든 상판과 가전이 들어갈 자리
  219: { what: '벽까지 깎을, 가구의 묶음에 든 상판', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const box = h\('input', \{ type: 'checkbox', 'data-fit': key \}\);$/ },
  220: { what: '가전의 몸과 자리의 크기, 띄울 거리, 문의 두께와 각, 바람 구멍, 무게', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · in · cm² · in² · kg · lb · °)', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-niche': key, / },
  221: { what: '문을 여는 쪽, 콘센트를 둘 데, 넣을 가전, 칸', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-niche': key, / },
  222: { what: '가전의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const name = h\('input', \{ type: 'text', class: 'nest-input', 'data-niche': `\$\{id\}-name`, / },
  // 631차: 벽에 다는 장의 고정
  223: { what: '하나가 견디는 무게와 힘, 간격과 거리, 여유의 배수, 각재의 자리와 간격, 폭, 속에 넣을 무게', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · in · kg · lb · N · lbf). 표의 칸은 aria-label이 가구와 머리글, 단위를 말한다', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-hang': key, / },
  224: { what: '고정하는 법, 고정이 물리는 데, 무게를 넣는 법', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-hang': key, / },
  225: { what: '고정의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const name = h\('input', \{ type: 'text', class: 'nest-input', 'data-hang': `\$\{id\}-name`, / },
  226: { what: '각재의 자리들', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름에 쉼표로 이으라는 말과 단위, 틀리면 까닭에 보기(400, 850, 1300)', code: /^\s*const at = h\('input', \{ type: 'text', class: 'nest-input', 'data-hang': `wall-\$\{k\}-at`, / },
  227: { what: '나란히 닿은 장을 묶어 다는가', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const tie = h\('input', \{ type: 'checkbox', 'data-hang': 'tie' \}\);$/ },
  228: { what: '그 가구를 벽에 거는가', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const on = h\('input', \{ type: 'checkbox', 'data-hang': `unit-\$\{no\}-on`, / },
  // 632차: 가구 속의 조명
  229: { what: '프로파일과 띠, 안정기의 크기 · 용량 · 전압, 남길 살과 구멍의 지름, 조명과 안정기의 자리', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · in · W · V · %)', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-light': key, / },
  230: { what: '가구와 판, 면, 재는 끝, 물건, 물릴 안정기, 전선이 나가는 끝', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-light': key, / },
  231: { what: '파 넣기, 같은 판 모두, 판을 뚫고 나감, 토막마다 달기, 돌려 놓기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-light': key \}\);$/ },
  232: { what: '프로파일과 띠, 안정기의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const name = h\('input', \{ type: 'text', class: 'nest-input', 'data-light': `\$\{id\}-name`, / },
  // 633차: 위에서 놓는 인덕션과 개수대
  233: { what: '기구의 크기와 띄울 거리, 배수구와 전선의 자리, 놓을 자리', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · in)', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-drop': key, / },
  234: { what: '기구와 갈래, 밑의 장과 상판, 맞추는 법과 재는 끝', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-drop': key, / },
  235: { what: '기구의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const name = h\('input', \{ type: 'text', class: 'nest-input', 'data-drop': `\$\{id\}-name`, / },
  236: { what: '가로대와 윗판을 파내기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const dig = h\('input', \{ type: 'checkbox', 'data-drop': 'notch' \}\);$/ },
  // 634차: 이어진 장의 폭 나누기
  237: { what: '새 폭과 가장 좁은 · 넓은 폭, 줄의 새 길이', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · in)', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-lineup': key, / },
  238: { what: '어느 줄, 그대로 둘 끝, 남는 것과 칸을 나누는 법', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-lineup': key, / },
  239: { what: '남는 것을 나눔, 다른 줄도 함께, 철물을 새 길이로, 그 자리에 둔다', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-lineup': key, / },
  // 635차: SketchUp으로 되돌리기
  240: { what: '보이는 것 모두 · 달라진 가구만', kind: 'radio', shown: 'label 감쌈', a: '통과', code: /const x = h\('input', \{ type: 'radio', name: 'back-scope', / },
  241: { what: '이름의 띄어쓰기와 기호를 _로', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const plain = h\('input', \{ type: 'checkbox', 'data-back': 'plain' \}\);$/ },
  // 636차: 앞판의 줄과 틈 맞추기
  242: { what: '맞출 틈, 맞추려던 것으로 볼 만큼, 덮는 폭과 컵의 거리의 하한', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · in)', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-front': key, / },
  243: { what: '어느 벽, 줄을 맞출 장', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-front': key, / },
  244: { what: '가로 줄, 세로 줄, 앞판만 다시 켠다, 줄마다 맞춘다', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-front': key, / },
  // 638차: 장 안의 선반 · 서랍 · 칸막이, 되돌려 줄 파일의 무늬 그림
  248: { what: '선반의 높이(곁에 선반의 이름 단추와 단위), 왼쪽 칸의 폭과 이보다 낮은 칸은 말하기(감싼 이름표)', kind: 'text', shown: '칸 곁 글', a: '통과', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-inside': key, / },
  249: { what: '어느 가구, 본보기로 쓸 선반', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-inside': key, / },
  // 639차: 쌓인 서랍
  251: { what: '통만 가까운 줄 구멍에 맞추기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const snap = h\('input', \{ type: 'checkbox', 'data-inside': `stack-snap-/ },
  // 640차: 통의 높이
  252: { what: '위쪽 구멍이 위 끝을 따라가기', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const top = h\('input', \{ type: 'checkbox', 'data-inside': `stack-top-/ },
  250: { what: '무늬 그림도 담는다', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const pics = h\('input', \{ type: 'checkbox', 'data-back': 'pics' \}\);$/ },
  // 637차: 짠 문의 홈과 장부
  245: { what: '홈의 깊이, 여유, 장부의 길이와 어깨, 견줄 값 다섯', kind: 'text', shown: 'label 감쌈', a: '통과', format: '이름의 끝에 단위(mm · in)', code: /^\s*const x = h\('input', \{ type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-door': key, / },
  246: { what: '어느 벽, 칸에 든 것', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('select', \{ class: 'nest-input', 'data-door': key, / },
  247: { what: '문마다 홈과 장부를 넣는다', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-door': key \}/ },
  // 606차 포장과 출고
  102: { what: '한 묶음의 무게와 크기의 한계, 재질의 밀도', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-load': id, inputmode: 'decimal', / },
  103: { what: '부품으로(조립한 채) 쌀 가구와 따로 쌀 것', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'checkbox', 'data-load': id \}\);$/ },
  104: { what: '싸는 법', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const how = h\('select', \{ class: 'nest-input', 'data-load': 'how' \}, / },
  // 607차
  105: { what: '이름표와 출고 목록에 적을 현장이나 고객의 이름', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-load': 'site', / },
  106: { what: '부품을 다른 묶음으로 옮기는 칸들(옮길 묶음 · 부품 · 개수 · 놓을 묶음)', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const el = h\('select', \{ class: 'nest-input', 'data-load': id, / },
  // 608차 설치도
  107: { what: '드나드는 문의 폭과 높이', kind: 'text', shown: 'label 감쌈', a: '통과', code: /^\s*const x = h\('input', \{ type: 'text', class: 'nest-input', 'data-put': id, inputmode: 'decimal', / },
  108: { what: '설치도의 종이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const paper = h\('select', \{ class: 'nest-input', 'data-put': 'paper' \}, / },
  109: { what: '무엇으로 볼지(벽 · 놓을 것 · 보지 않음)', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const el = h\('select', \{ class: 'nest-input', 'data-put': `as-\$\{key\}` \}, / },
  // 603차 조립 설명서
  89: { what: '조립 설명서의 「설명할 가구」', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const which = h\('select', \{ class: 'nest-input', 'data-step': 'unit', \.\.\.SKIP \}\);$/ },
  90: { what: '조립 설명서의 종이', kind: 'select', shown: 'label 감쌈', a: '통과', code: /^\s*const paper = h\('select', \{ class: 'nest-input', 'data-step': 'paper' \}, / },
  44: { what: '가공 도면의 「가공이 있는 부품만」 체크', kind: 'checkbox', shown: 'label 감쌈', a: '통과', code: /^\s*const only = h\('input', \{ type: 'checkbox', 'data-draw': 'worked' \}\);$/ },
};

/** src의 자리 — 파일(src 기준) → 표 줄(파일 안 차례) */
const FILES: Record<string, number[]> = {
  'app/app.ts': [1, 2, 3],
  'app/attrview.ts': [4],
  'app/barview.ts': [87, 40],
  'app/clipboard.ts': [5],
  'app/compareview.ts': [24],
  'app/drawview.ts': [42, 43, 44],
  'app/apartview.ts': [45, 48, 46, 58, 47],
  'app/furnview.ts': [61],
  'app/sizeview.ts': [49, 50, 57, 51, 52],
  'app/packview.ts': [53, 54, 55, 56, 59, 60],
  'app/edgeview.ts': [38, 37, 41],
  'app/recut.ts': [39, 64],
  'app/spares.ts': [65],
  'app/goodsview.ts': [66, 218, 67, 68],
  'app/costview.ts': [69, 70],
  'app/orderview.ts': [71, 72, 73, 74, 75],
  'app/ordersample.ts': [76, 77, 78],
  'app/sheetsview.ts': [79, 80, 81, 82, 83],
  'app/shopview.ts': [84, 174, 175, 85, 86],
  'app/stepview.ts': [89, 90],
  'app/checkview.ts': [91, 92, 93, 94, 168, 169, 171, 172],
  'app/installview.ts': [107, 108, 109],
  'app/poolview.ts': [157, 110, 111, 112, 113, 114, 115, 116],
  'app/stockview.ts': [117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127],
  'app/matchview.ts': [128, 129, 130],
  'app/setsview.ts': [135, 136, 137, 138],
  'app/resizeview.ts': [139, 140, 141, 142, 143],
  'app/finishview.ts': [144, 145, 146, 147, 148, 156, 149, 150],
  'app/fitview.ts': [158, 159, 160, 161, 219],
  'app/hangview.ts': [223, 224, 225, 226, 227, 228],
  'app/lightview.ts': [229, 230, 231, 232],
  'app/dropview.ts': [233, 234, 235, 236],
  'app/rowview.ts': [237, 238, 239],
  'app/frontview.ts': [242, 243, 244],
  'app/insideview.ts': [251, 252, 248, 249],
  'app/doorview.ts': [245, 246, 247],
  'app/backview.ts': [240, 241, 250],
  'app/nicheview.ts': [220, 221, 222],
  'app/runview.ts': [163, 164, 165, 166, 162, 170, 167],
  'app/proposalview.ts': [151, 152, 153, 154, 155],
  'app/loadview.ts': [102, 105, 106, 103, 104],
  'app/leadview.ts': [176, 177, 178, 179, 188, 189, 190, 180, 181, 182, 183],
  'app/paintview.ts': [191, 192, 193, 194, 195],
  'app/hingeview.ts': [196, 197, 198, 199, 200, 201],
  'app/routeview.ts': [202, 203, 204],
  'app/holeview.ts': [205, 206, 207],
  'app/railview.ts': [208, 209, 210, 211, 212],
  'app/surveyview.ts': [213],
  'app/topview.ts': [214, 215, 216, 217],
  'app/remakeview.ts': [185, 186, 187],
  'app/quoteview.ts': [95, 96, 97, 98, 99, 100, 184, 101],
  'app/exporter.ts': [6, 7],
  'app/exportmesh.ts': [20, 21, 28, 22],
  'app/i18n.ts': [8, 9, 10],
  'app/infotab.ts': [23, 11, 12, 13, 14],
  'app/labelview.ts': [35, 36, 62, 63, 173],
  'app/nestview.ts': [131, 132, 133, 31, 32, 88, 134, 33, 34],
  'app/openurl.ts': [19],
  'app/panel.ts': [15, 16, 17],
  'app/platesview.ts': [29, 30],
  'app/printscale.ts': [25, 26, 27],
  'app/vcb.ts': [18],
};

const SRC = resolve(__dirname, '../../src');
const ROWS = Array.from({ length: 252 }, (_, i) => i + 1);
/** 입력 칸 자리(지시문 grep 꼴 — 칸을 만드는 h·createElement, 글을 고치는 칸 contenteditable) */
const SITE = /h\('(?:input|select|textarea)'|createElement\('(?:input|select|textarea)'\)|contenteditable/;
/** 주석을 뺀 소스 글(줄 차례는 그대로 — keytrap249 꼴). CSS는 블록 주석만 */
const code = decomment;
const css = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''));
const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts') || f.endsWith('.css')).map((f) => f.split(sep).join('/'));
const read = (f: string): string => (f.endsWith('.css') ? css : code)(readFileSync(resolve(SRC, f), 'utf8'));
/** marker(그대로의 글) 뒤 첫 「{」부터 짝 「}」까지의 몸통 */
const body = (src: string, marker: string): string => {
  const at = src.indexOf(marker);
  expect(at, marker).toBeGreaterThanOrEqual(0);
  const open = src.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  return '';
};

describe('250차 감사 표 — 입력 칸 자리(소스 글)', () => {
  it('src의 입력 칸 자리가 모두 표(FILES)에 들고 그 줄이 판정을 가진다 — 새 자리는 표에 더해야 통과', () => {
    expect(files.length).toBeGreaterThan(40);
    const found: Record<string, string[]> = {};
    for (const f of files) {
      const lines = read(f)
        .split('\n')
        .filter((l) => SITE.test(l));
      if (lines.length) found[f] = lines;
    }
    expect(Object.fromEntries(Object.entries(found).map(([f, l]) => [f, l.length]))).toEqual(Object.fromEntries(Object.entries(FILES).map(([f, rows]) => [f, rows.length])));
    for (const [f, rows] of Object.entries(FILES)) rows.forEach((n, i) => expect(found[f]?.[i], `표 ${n}번 줄 — ${f}`).toMatch(FIELD[n]!.code));
    // 표 줄: 1~18이 자리마다 하나씩, 판정이 있거나 셈 밖 까닭
    expect(Object.keys(FIELD).map(Number)).toEqual(ROWS);
    expect(Object.values(FILES).flat().sort((a, b) => a - b)).toEqual(ROWS);
    for (const [n, r] of Object.entries(FIELD)) expect(!!r.what && !!r.kind && !!r.a === !!r.shown && !!r.a !== !!r.out, n).toBe(true);
    // 셈: 자리 18 = 셈 밖 6 + 판정 12 — (가) 통과 10(감싼 label 6·label for 1·칸 곁 글 3)·실패 1(둠)·고침 1, (나) 받는 꼴이 정해진 칸 1
    const rows = Object.entries(FIELD);
    const pick = (ok: (r: Row) => boolean): number[] => rows.filter(([, r]) => ok(r)).map(([n]) => Number(n));
    expect(pick((r) => !!r.out)).toEqual([3, 4, 5, 8, 9, 10, 23]);
    // 유입 ④-1: 19(파일 주소 칸) — 통과·감싼 label·받는 꼴 안내 각 +1
    // 559차: 20·21(3D 파일 저장 창) — 통과·감싼 label 각 +2. 560차: 22(단면으로 자른 모양) +1
    // 561차: 23(견줄 SKP 고르기) — 셈 밖 +1. 24(견주기 탭 체크) — 통과·감싼 label +1. 25~27(인쇄 크기) — 통과·칸 곁 글 +3, 받는 꼴 안내 +1
    // 563차: 28(저장 창)·29·30(판 부품 탭) — 통과·감싼 label 각 +3
    // 565차: 31·32(재단 배치) — 통과·감싼 label 각 +2, 받는 꼴 안내 +1. 566차: 33(묶음의 돌리기) — 통과·감싼 label +1. 568차: 34(부품의 돌리기) — 통과·감싼 label +1
    // 571차: 35·36(이름표 인쇄) — 통과·감싼 label 각 +2, 받는 꼴 안내 +1. 575차: 38(테이프 두께) — 통과·감싼 label·받는 꼴 안내 각 +1. 578차: 39(다시 자를 부품의 갈래) — 통과·감싼 label +1. 579차: 40(각재 자르기) — 통과·감싼 label·받는 꼴 안내 각 +1. 583차: 41(「그 변 모두」) — 통과·감싼 label +1
    // 592차: 57~60(가구 고르기 둘 · 가구마다 나눠 넣기 · 넣을 가구 번호) — 통과·감싼 label 각 +4, 61(줄마다의 가구 번호) — 통과·칸 곁 글(그 줄의 묶음 이름과 목록 위의 안내) +1, 받는 꼴 안내 +2
    // 595차: 64·65(이미 자른 개수 · 재료로 쓸 남은 부품) — 통과·감싼 label 각 +2, 받는 꼴 안내 +1
    // 591차: 53~56(작업 묶음) — 통과·감싼 label 각 +4
    // 590차: 48(조립 그림의 몇째)·49~52(치수 도면) — 통과·감싼 label 각 +5
    // 589차: 45~47(조립 그림의 번호 보이기 · 떨어뜨리기 막대 · 종이) — 통과·감싼 label 각 +3
    // 605차: 95~101(견적서) — 통과·감싼 label 각 +7
    // 606차: 102~104(포장과 출고) — 〃 +3. 607차: 105·106(현장의 이름 · 부품 옮기기) — 〃 +2. 608차: 107~109(설치도) — 〃 +3
    // 610차: 117~127(가진 재료와 발주) — 통과·감싼 label 각 +11, 받는 꼴 안내 +3
    // 612차: 131~133(원판을 켜는 차례의 톱의 한계 · 체크 · 먼저 켤 쪽) — 통과·감싼 label 각 +3, 받는 꼴 안내 +1
    // 611차: 128~130(무늬를 이을 묶음의 고르는 칸 · 문짝 사이 · 더할 부품 번호) — 통과·감싼 label 각 +3, 받는 꼴 안내 +2
    // 604차: 91~94(만들기 전 점검의 경첩 쪽 · 값 · 볼 것 · 종이) — 통과·감싼 label 각 +4, 받는 꼴 안내 +1
    // 603차: 89·90(조립 설명서의 가구 · 종이) — 통과·감싼 label 각 +2
    // 588차: 42~44(가공 도면의 부품 번호 · 종이와 재는 기준 · 가공이 있는 부품만) — 통과·감싼 label 각 +3, 받는 꼴 안내 +1
    // 615차: 143(얹은 선반) · 144~150(마감 바꿔 보기) · 151~155(제안서) — 통과 +13, 감싼 label +12, 칸 곁 글 +1(적어 둔 재질의 색 — 곁에 재질의 이름), 받는 꼴 안내 +2
    // 616차: 156(재질의 그림) · 157(모은 현장의 묶음) · 158~161(현장 벽에 맞추기) — 통과 +6, 감싼 label +5, 칸 곁 글 +1(표의 머리 글), 받는 꼴 안내 +2
    // 620차: 176 ~ 184(공정 시간과 납기, 견적서의 다 되는 날) — 통과 +9, 감싼 label +8, 칸 곁 글 +1(앞날과 다음 날의 단추 사이), 받는 꼴 안내 +1
    // 619차: 171 ~ 175(판마다의 몰린 무게와 자리, 이름표의 QR, 더할 단계) — 통과 +5, 감싼 label +5, 받는 꼴 안내 +2. 자리 글: 몰린 무게의 자리(비우면 가운데), 새 두께(지금 두께), 더할 단계의 보기
    // 618차: 168 · 169(재질마다의 값, 판마다의 무게) · 170(좌우 뒤집기) — 통과 +3, 감싼 label +2, 칸 곁 글 +1(표의 머리 글), 받는 꼴 안내 +2
    // 617차: 162~167(우리 장으로 벽 채우기) — 통과 +6, 감싼 label +5, 칸 곁 글 +1(표의 머리 글), 받는 꼴 안내 +1
    // 622차: 188 ~ 195(칠하기와 사이에 끼울 공정) — 통과 +8, 감싼 label +8
    // 621차: 185 ~ 187(다시 만들기) — 통과 +3, 감싼 label +3
    // 623차: 196 ~ 201(문의 경첩과 쇼바) — 통과 +6, 감싼 label +4 · 칸 곁 글 +2
    // 624차: 202 ~ 204(라우터 프로그램) — 통과 +3, 감싼 label +3
    // 625차: 205 ~ 212(콘센트와 전선 구멍, 서랍과 레일) — 통과 +8, 감싼 label +6 · 칸 곁 글 +2
    // 626차: 213(가구마다 확인) — 통과 +1, 감싼 label +1
    // 627차: 214 ~ 218(상판을 나누고 잇기, 나무 조각) — 통과 +5, 감싼 label +5
    // 631차: 223~228(벽에 다는 장의 고정) — 통과 · 감싼 label 각 +6, 받는 꼴 안내 +2
    // 640차: 252(위쪽 구멍이 위 끝을 따라가기) — 통과 · 감싼 label 각 +1
    // 639차: 251(통만 가까운 줄 구멍에 맞추기) — 통과 · 감싼 label 각 +1
    // 638차: 248~250(장 안의 선반 · 서랍 · 칸막이, 무늬 그림) — 통과 +3, 감싼 label +2, 칸 곁 글 +1
    // 637차: 245~247(짠 문의 홈과 장부) — 통과 · 감싼 label 각 +3, 받는 꼴 안내 +1
    // 636차: 242~244(앞판의 줄과 틈 맞추기) — 통과 · 감싼 label 각 +3, 받는 꼴 안내 +1
    // 634차: 237~239(이어진 장의 폭 나누기) — 통과 · 감싼 label 각 +3, 받는 꼴 안내 +1
    // 635차: 240 · 241(SketchUp으로 되돌리기) — 통과 · 감싼 label 각 +2
    // 633차: 233~236(위에서 놓는 인덕션과 개수대) — 통과 · 감싼 label 각 +4, 받는 꼴 안내 +1
    // 632차: 229~232(가구 속의 조명) — 통과 · 감싼 label 각 +4, 받는 꼴 안내 +1
    // 630차: 219(묶음에 든 상판) · 220~222(가전이 들어갈 자리) — 통과 · 감싼 label 각 +4, 받는 꼴 안내 +1
    expect([pick((r) => r.a === '통과'), pick((r) => r.a === '실패'), pick((r) => r.a === '고침')]).toEqual([[2, 6, 7, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191, 192, 193, 194, 195, 196, 197, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252], [1], [12]]);
    expect((['label 감쌈', 'label for', '칸 곁 글', '없음'] as const).map((s) => pick((r) => r.shown === s))).toEqual([[2, 6, 7, 15, 16, 17, 19, 20, 21, 22, 24, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 62, 63, 64, 65, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 139, 140, 141, 142, 143, 144, 145, 146, 147, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 160, 161, 162, 163, 164, 166, 167, 168, 169, 171, 172, 173, 174, 175, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191, 192, 193, 194, 195, 196, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 211, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 249, 250, 251, 252], [12, 18, 84], [11, 13, 14, 25, 26, 27, 61, 66, 138, 148, 159, 165, 170, 176, 197, 198, 210, 212, 248], [1]]);
    expect(pick((r) => !!r.format)).toEqual([18, 19, 26, 31, 35, 38, 40, 42, 60, 61, 64, 70, 84, 92, 113, 116, 117, 118, 126, 129, 130, 131, 138, 139, 149, 150, 156, 159, 165, 168, 169, 171, 172, 177, 192, 196, 197, 202, 206, 208, 212, 215, 220, 223, 226, 229, 233, 237, 242, 245]);
    // 셈이 비지 않는 대조: 칸을 만드는 꼴 셋(h·createElement·contenteditable)은 잡고, 이름표·주석 속 낱말은 잡지 않는다
    for (const s of [`h('select', {`, `h('textarea', {`, `document.createElement('input')`, `'[contenteditable]'`]) expect(SITE.test(s), s).toBe(true);
    expect(SITE.test(`h('label', { class: 'search-label', for: id }, find)`)).toBe(false);
    expect(code("// h('input', {})\nconst a = 1;")).not.toMatch(SITE);
  });

  it('판정 근거: 통과 칸은 보이는 이름표가 칸을 감싸거나(for) 칸 곁에 이름 글이 있고, 측정값 칸은 넣기 전에 받는 꼴이 보이며, 자리 글만으로 이름을 보이는 칸·꼭 넣어야 하는 칸은 없다', () => {
    const app = read('app/app.ts');
    const ex = read('app/exporter.ts');
    const info = read('app/infotab.ts');
    const panel = read('app/panel.ts');
    const vcb = read('app/vcb.ts');
    // 1 단면 위치 막대: 이름표 없이 무리 안에 그대로(따로 단 이름·풀이뿐 — 둠)
    expect(app).toContain(`h('div', { class: 'tgroup sec-group', role: 'group', 'aria-label': '단면 보기' }, secMenuBtn, h('div', { class: 'tgroup seg wide-only' }, ...secBtns.values()), secRange, secFlip, secFill),`);
    expect(app).not.toMatch(/h\('label'[^\n]*secRange/);
    // 2 시야각: 보이는 글 「시야각」과 값을 품은 label
    expect(app).toContain(`h('label', { class: 'fov' }, h('span', { class: 'fov-label' }, '시야각'), fovRange, fovValue),`);
    // 6·7 그림 저장: label이 칸과 글을 감싸고, 크기 라디오 묶음은 legend 「크기」
    expect(ex).toContain("return h('label', { class: 'ex-opt' }, input, h('span', {}, label), h('small', { 'data-i18n-skip': '' }, `${s.width} × ${s.height}`));");
    expect(ex).toContain(`return h('label', { class: 'ex-opt' }, input, h('span', {}, label));`);
    expect(ex).toMatch(/h\(\s*'fieldset',\s*\{ class: 'ex-group' \},\s*h\('legend', \{\}, '크기'\),/);
    // 11·13·14 줄 보이기 체크: 같은 줄에서 체크 바로 뒤 종류 칩·이름 글
    expect(body(info, 'function outlineRow(')).toMatch(/\bcb,\s*h\('span', \{ class: `kind k-\$\{r\.kind\}` \}, KIND_LABEL\[r\.kind\]\),\s*h\('span', \{ class: 'name', translate: 'no' \}, uiName\(r\.name\)/);
    expect(body(info, 'function searchRow(')).toMatch(/\bcb,\s*h\('span', \{ class: `kind k-\$\{kind\}` \}, KIND_LABEL\[kind\]\),\s*h\(\s*'span',\s*\{ class: 'name', translate: 'no' \},\s*uiName\(name\)/);
    expect(body(info, 'function nodeRow(')).toMatch(/twisty,\s*cb,\s*h\('span', \{ class: `kind k-\$\{kind\}` \}, KIND_LABEL\[kind\]\),\s*h\(\s*'span',\s*\{ class: 'name', translate: 'no' \},\s*uiName\(name\)/);
    // 12 구성 찾기 칸(고침): 칸 앞 보이는 이름표(for) — 글은 자리 글이던 같은 열쇠, 칸에는 자리 글·따로 단 이름이 없다
    const search = body(info, 'function searchBox(');
    expect(search).toContain(`const find = '이름·정의·태그·재질·속성으로 찾기';`);
    expect(search).toContain(`h('label', { class: 'search-label', for: id }, find), input);`);
    expect(body(search, `const input = h('input', {`)).not.toMatch(/placeholder|aria-label/);
    // 15·16·17 패널 체크: label이 칸과 이름 글을 감쌈
    expect(panel).toContain("return h('label', { class: `prow opt${disabled ? ' off' : ''}`, title }, cb, h('span', { class: 'name' }, label), countEl(count));");
    expect(body(panel, 'const tagRow = (t: TagRow, depth: number): HTMLElement => {')).toMatch(/h\(\s*'label',[\s\S]*\bcb,[\s\S]*h\('span', \{ class: 'name', translate: 'no' \}, t\.name\),/);
    expect(body(panel, 'd.tagFolders.forEach((f, i) => {')).toMatch(/h\(\s*'label',[\s\S]*\bcb,[\s\S]*h\('span', \{ class: 'name', translate: 'no' \}, f\.name \|\| uiText\('\(이름 없는 폴더\)'\)\),/);
    // 18 측정값 칸: label for, (나) 넣기 전에 칸 안 지금 값(모형 단위 글 — 입력 중이 아니면 칸 값)·각도 풀이의 꼴
    expect(vcb).toContain(`this.label = h('label', { class: 'vcb-label', for: id }, KIND_TEXT.length.label);`);
    expect(vcb).toContain(`title: '각도(도, 경사 1:6)를 치고 Enter: 중심을 지나 그 각도로 돈 안내선을 둡니다'`);
    expect(body(vcb, '  setLive(text: string): void {')).toContain('if (!this.editingValue) this.input.value = text;');
    expect(app).toContain('this.vcb.setLive(value === null || !d ? \'\' : kind === \'angle\' ? formatAngle(value, d.units, { tolerance }) : formatLength(value * mmPerSceneUnit(d.scene.units), d.units, { tolerance }));');
    // 19 파일 주소 칸: label이 보이는 글 「파일 주소」와 칸을 감싸고, 칸 아래 늘 보이는 안내 글을 칸에 잇는다(자리 글·따로 단 이름 없음)
    const ou = read('app/openurl.ts');
    expect(ou).toContain(`h('label', { class: 'ou-label' }, h('span', {}, '파일 주소'), input), h('p', { class: 'ou-hint', id: 'ou-hint' }, 'GitHub 파일 주소도 됩니다')`);
    expect(body(ou, `const input = h('input', {`)).toContain(`'aria-describedby': 'ou-hint',`);
    expect(body(ou, `const input = h('input', {`)).not.toMatch(/placeholder|aria-label/);
    // 자리 글: 칸에 다는 곳 0 — src에 남은 글은 번역층이 옮기는 속성 목록 둘뿐(스타일 ::placeholder 규칙은 566차 재단 배치 칸 하나)
    const ph = Object.fromEntries(files.map((f) => [f, read(f).match(/placeholder/g)?.length ?? 0] as const).filter(([, n]) => n > 0));
    // 566차: 재단 배치 묶음의 칸(31번) — 이름은 감싼 label이 보이고, 자리 글은 비워 두면 따를 위 칸의 값(뜻은 위의 안내 글이 말함). 위 칸을 고치면 함께 바뀐다. 569차: 남은 토막의 칸에는 자리 글이 없다(null)
    // 599차: 재단 의뢰표의 글 칸(72번) — 이름은 감싼 label이 보이고, 자리 글은 비워 두면 적을 처음 글이다(칸의 이름 · 「이름 없는 서식」 등)
    // 600차: 도면 한 벌의 글 칸(80번) — 이름은 감싼 label이 보이고, 자리 글은 비워 두면 쓸 장면의 이름이다
    // 607차: 현장의 이름(105번) — 이름은 감싼 label이 보이고, 자리 글은 비워 두면 적을 이름(견적서의 받는 사람이나 파일 이름)이다
    // 614차: 새 폭 · 높이 · 깊이(139번) — 이름은 감싼 label이 보이고, 자리 글은 비워 두면 그대로인 지금 크기다
    // 615차: 안의 이름(145번) · 제안서의 제목(151번) · 고객이 볼 재질의 이름(155번) — 이름은 감싼 label이 보이고, 자리 글은 비워 두면 쓸 이름이다. 칸마다 자리 글과 data-i18n-keep의 속성 이름으로 두 번
    // 631차 +1: 벽에 거는 장의 속에 넣을 무게(이름표가 있고, 자리 글은 비웠을 때 쓰는 모두의 값)
    expect(ph).toEqual({ 'app/checkview.ts': 1, 'app/finishview.ts': 2, 'app/hangview.ts': 1, 'app/i18n.ts': 2, 'app/loadview.ts': 2, 'app/nestview.ts': 4, 'app/orderview.ts': 1, 'app/proposalview.ts': 4, 'app/quoteview.ts': 3, 'app/resizeview.ts': 2, 'app/sheetsview.ts': 1, 'app/shopview.ts': 1, 'app/styles.css': 1 });
    const nest = read('app/nestview.ts');
    expect([nest.includes('label(f, this.unit), lot === undefined ? null : this.typed[f], value, set);'), nest.includes("return h('label', { class: 'nest-field' }, h('span', {}, name), input);"), nest.includes('x.placeholder = v;')]).toEqual([true, true, true]);
    // (다) 꼭 넣어야 하는 칸: 없음
    expect(files.filter((f) => /\brequired\b|aria-required/.test(read(f)))).toEqual([]);
  });
});

// ───────────────────────── 고친 것: 구성 찾기 칸의 보이는 이름표(실제 패널) ─────────────────────────

describe('250차 고친 것: 구성 찾기 칸의 이름은 보이는 이름표에서 온다(WCAG 3.3.2)', () => {
  it('구성 탭(나무·한 단계 목록이 같은 searchBox): 칸 앞 이름표(label for)가 숨지 않고 같은 글을 보이며, 칸에는 자리 글·따로 단 이름이 없다 — 찾는 글을 친 뒤 다시 그려도 그대로', () => {
    const d = rowDoc();
    d.panelTab = 'outline';
    const noop = (): void => {};
    const host: PanelHost = {
      setTagVisible: noop, setAllTagsVisible: noop, setOutlineVisible: noop, setNodeVisible: noop, setExpanded: noop, collapseAll: noop, setPickMode: noop,
      setShowSoft: noop, setShowHidden: noop, setFolderVisible: noop, setAnnotationVisible: noop, setFileSection: noop, applyPage: noop,
      hideSelection: noop, isolateSelection: noop, unhideAll: noop, isolated: false, measureHint: null, measureLogList: [],
      copyMeasure: noop, clearMeasureLog: noop,
      select: noop, selectPickedPart: noop, zoomToSelection: noop, closePanel: noop, measuring: false,
    };
    const panel = new Panel(host);
    document.body.append(panel.el);
    panel.el.hidden = false;
    panel.show(d);
    const check = (value: string): void => {
      const all = [...panel.el.querySelectorAll<HTMLInputElement>('.pbody input[type="search"]')];
      expect(all).toHaveLength(1);
      const input = all[0]!;
      expect(input.value).toBe(value);
      const labels = [...(input.labels ?? [])];
      expect(labels.map((l) => [l.className, l.textContent, l.htmlFor])).toEqual([['search-label', '이름·정의·태그·재질·속성으로 찾기', input.id]]);
      expect(input.id).toBe('outline-search');
      expect(document.querySelectorAll(`[id="${input.id}"]`)).toHaveLength(1);
      // 이름표는 같은 찾기 영역 안 칸 바로 앞이고, 이름표에서 문서까지 hidden인 조상이 없다
      const label = labels[0]!;
      expect([label.parentElement, label.nextElementSibling]).toEqual([input.parentElement, input]);
      for (let el: HTMLElement | null = label; el && el !== document.body; el = el.parentElement) expect(el.hidden, el.className).toBe(false);
      // 이름은 이름표에서: 자리 글·따로 단 이름이 없다(찾기 영역 이름은 그대로)
      expect(['placeholder', 'aria-label', 'aria-labelledby'].map((a) => input.getAttribute(a))).toEqual([null, null, null]);
      expect([input.parentElement!.getAttribute('role'), input.parentElement!.getAttribute('aria-label')]).toEqual(['search', '그룹·컴포넌트 찾기(이름·정의·태그·재질·속성)']);
    };
    check('');
    d.outlineQuery = 'Near';
    panel.rerender();
    check('Near');
    // 스타일: 이름표 규칙은 보이는 블록이고, 이름표·찾기 영역을 숨기는 규칙이 없다(어느 미디어 조건에서도)
    const sheet = css(readFileSync(resolve(SRC, 'app/styles.css'), 'utf8'));
    expect(body(sheet, '.search-label {')).toMatch(/display:\s*block;/);
    const hide = [...sheet.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter(([, sel, decl]) => /search-(?:label|box)/.test(sel!) && /display:\s*none|visibility:\s*hidden/.test(decl!));
    expect(hide.map(([, sel]) => sel!.trim())).toEqual([]);
    // 이름표 글은 사전에 있던 열쇠(새 원문 0 — 네 언어 값이 있다)
    for (const lang of ['en', 'ja', 'zh-CN', 'de']) {
      const cat = JSON.parse(readFileSync(resolve(__dirname, `../../site/locales/${lang}.json`), 'utf8')) as Record<string, string>;
      expect(cat['이름·정의·태그·재질·속성으로 찾기'], lang).toMatch(/\S/);
    }
  });
});
