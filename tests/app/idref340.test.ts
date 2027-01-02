// @vitest-environment jsdom
/**
 * 340차 (A): id 참조 무결성 감사(WCAG 4.1.2 이름·역할·값(A)·1.3.1 정보와 관계(A) — NC 326차와 같은 주제).
 * id를 가리키는 속성(aria-labelledby·aria-describedby·aria-controls·aria-owns·aria-activedescendant·aria-errormessage·aria-details·label[for]·
 * input[list]·td[headers]·[form]·[popovertarget]·쪽 안 href="#…")이 앱의 모든 상태에서 꼭 하나뿐인 있는 요소를 가리키는지, 문서에 같은 id가 둘 이상 생기지 않는지 본다
 * (가리키는 id가 없으면 접근 이름·설명이 말없이 비고, id가 겹치면 화면 낭독기가 엉뚱한 요소를 읽는다).
 * (가) id 참조 표: src/app에서 속성을 두는 줄과 id를 만드는 줄(주석 줄·getAttribute 읽기·removeAttribute·자료 객체의 id 필드 빼고)을 파일마다 세어 고정한다 —
 *     새 자리가 생기면 여기서 걸린다(그 상태를 아래 (나)에 더한다). 짝·상태 표: .runtime/r340/idref-table.md.
 * (나) 실제 앱(landmarks338 꼴 — 가짜 WebGL2·matchMedia·그림 틀): 시작 화면·최근 문서(두 번 그림)·예제 모형·장면 바꿈·패널 탭 넷(두 번 그림)·패널 받기 실패 글 둘·
 *     측정 띠(기록 둘·기록 펼침)·메뉴 넷(보기 설정·앱 설정은 닫았다 다시)·언어 메뉴·그림 저장 창(닫았다 다시)·단축키 창(닫았다 다시)·알림 셋 잇달아·영어에서
 *     ① 같은 id 0 ② 속성의 id마다 대상이 꼭 하나 ③ activedescendant는 그 위젯(또는 controls·owns 대상) 안, owns 대상은 주인 하나·주인의 조상 아님
 *     ④ label[for]는 레이블 받는 요소 ⑤ 닫았다 다시 열거나 두 번 그려도 ①② 그대로(최근 문서 ✕·기록 줄 복사는 제 줄을 가리킴)
 *     ⑥ 숨은 대상(보이는 칸이 hidden 요소를 가리킴 — 이름·설명 계산에 쓰이므로 어김 아님)은 상태마다 표(HIDDEN)로 고정.
 * (다) site-kit이 만드는 id(언어 메뉴·방문 통계 상자·통계 스크립트)와 앱이 만드는 id가 겹치지 않는다.
 * 어긴 것 목록 전체를 메시지로. 기다림은 조건과 마감 시간(공용 규칙 13번). 파일 끝에 시계·가짜를 되돌린다(공용 규칙 18·19번).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';
import { fastClosest } from './fast-closest';

// 367차(시간만 — 시험·단언 그대로): 이 파일 동안만 jsdom closest를 matches 오르기로 하고 같은 DOM 판 동안 답을 기억한다(영어로 바꿀 때 번역층이
// 글 마디마다 부르는 closest의 선택자 다시 풀기 — 275·276·279차 uilang 꼴, tests/app/fast-closest.ts)
fastClosest({ memo: true });

const ROOT = resolve(__dirname, '../..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── (가) id 참조 표(소스 글) ─────────────────────────

const COMMENT = /^\s*(?:\/\/|\*|\/\*)/;
/**
 * 속성을 두는 줄: h() 열쇠(따옴표 글 뒤 「:」)·setAttribute 첫 인자와 h()의 for — getAttribute 읽기·removeAttribute, h('form', …)의 요소 이름(여러 줄 h(의
 * 홀로 선 줄 — vcb.ts)은 빠짐
 */
const ATTR = '(aria-(?:labelledby|describedby|controls|owns|activedescendant|errormessage|details)|for|list|form|headers|popovertarget)';
const REF = new RegExp(`'${ATTR}':|setAttribute\\('${ATTR}',|[{,] (for|htmlFor): |\\.(htmlFor) = `);
/**
 * id를 만드는 줄: h()의 id 열쇠(「{ 」·「, 」 뒤 id: · id, · { id } — 값 자리의 id(`'aria-labelledby': id`)는 빠짐, 여러 줄 속성의 홀로 선 줄)·.id = 글·setAttribute('id' —
 * 자료 객체의 id 필드(장면·형상·워커 응답·단면)는 빠짐
 */
const MAKE = /\bh\('[a-z0-9]+', \{[^)]*?(?<=[{,] )id(?:[:,]| \})|^\s*\{ class: [^)]*, id: |^\s*id,\s*$|\.id = (?:id\b|`|')|setAttribute\('id'/;
/** 파일마다 [속성을 두는 줄 수, 무엇] */
const REFS: Record<string, [number, string]> = {
  // 503차: describedby +1 — 여는 동안 3D 보기·옆 패널 → 진행 막대(setBusy 한 줄이 두 영역에 둠, 끝나면 removeAttribute — MDN progressbar role 권고)
  'app.ts': [7, 'labelledby 1(최근 문서 카드) · owns 1(제목 막대 → 도구 막대) · controls 2(측정 기록 단추·창 가르개) · describedby 3(최근 문서 ✕·알림 다시 시도·여는 동안 영역 → 진행 막대)'],
  'infotab.ts': [2, 'for 1(구성 찾기 칸 이름표) · labelledby 1(정의 표)'],
  'measure.ts': [1, 'controls 1(방향 잠금 단추 → 잠글 방향 줄)'],
  // 571차
  'costview.ts': [3, 'describedby 3(재료비 셈의 값의 칸과 「기억한 값으로」 → 그 줄의 이름, 읽지 못한 값이면 그 까닭까지)'],
  // 606차
  // 608차
  'installview.ts': [1, 'describedby 1(설치도의 읽지 못한 문의 크기 → 까닭 글, 고치면 뗌)'],
  // 609차
  // 610차
  'stockview.ts': [3, 'describedby 3(발주 목록의 읽지 못한 칸 → 까닭 글: 고치면 바로 적는 칸 · 단추를 누를 때 읽는 칸 · 더하는 칸)'],
  // 611차
  'matchview.ts': [1, 'describedby 1(무늬를 이을 묶음의 못 받은 칸 → 까닭 글, 고치면 다시 그리며 없앰)'],
  'poolview.ts': [1, 'describedby 1(여러 현장의 원판 값의 칸 → 그 줄의 이름)'],
  'loadview.ts': [1, 'describedby 1(포장과 출고의 읽지 못한 값의 칸 → 까닭 글, 고치면 뗌)'],
  // 605차
  'leadview.ts': [1, 'describedby 1(공정 시간과 납기의 읽지 못한 수의 칸 → 까닭 글, 고치면 뗌)'],
  // 622차
  'paintview.ts': [1, 'describedby 1(칠하기의 읽지 못한 수의 칸 → 까닭 글, 고치면 뗌)'],
  // 623차
  'hingeview.ts': [1, 'describedby 1(문의 경첩과 쇼바의 읽지 못한 수의 칸 → 까닭 글, 고치면 뗌)'],
  // 624차
  'routeview.ts': [2, 'describedby 2(라우터 프로그램의 읽지 못한 값의 칸 → 까닭 글: 다시 그릴 때와 칠 때, 고치면 뗌)'],
  // 625차
  'topview.ts': [2, 'describedby 2(상판을 나누고 잇기의 읽지 못한 수의 칸 → 까닭 글: 다시 그릴 때와 칠 때, 고치면 뗌 — 627차)'],
  'holeview.ts': [2, 'describedby 2(콘센트와 전선 구멍의 읽지 못한 길이의 칸 → 까닭 글: 다시 그릴 때와 칠 때, 고치면 뗌)'],
  'hangview.ts': [1, 'describedby 1(벽에 다는 장의 고정의 읽지 못한 수와 각재의 자리의 칸 → 까닭 글, 고치면 뗌 — 631차)'],
  'rowview.ts': [1, 'describedby 1(이어진 장의 폭 나누기의 읽지 못한 수의 칸 → 까닭 글, 고치면 뗌 — 634차)'],
  'frontview.ts': [1, 'describedby 1(앞판의 줄과 틈 맞추기의 읽지 못한 수의 칸 → 까닭 글, 고치면 뗌 — 636차)'],
  'insideview.ts': [1, 'describedby 1(장 안의 선반 · 서랍 · 칸막이의 읽지 못한 수의 칸 → 까닭 글, 고치면 뗌 — 638차)'],
  'doorview.ts': [1, 'describedby 1(짠 문의 홈과 장부의 읽지 못한 수의 칸 → 까닭 글, 고치면 뗌 — 637차)'],
  'dropview.ts': [1, 'describedby 1(위에서 놓는 기구의 읽지 못한 수의 칸 → 까닭 글, 고치면 뗌 — 633차)'],
  'lightview.ts': [1, 'describedby 1(가구 속의 조명의 읽지 못한 수의 칸 → 까닭 글, 고치면 뗌 — 632차)'],
  'nicheview.ts': [1, 'describedby 1(가전이 들어갈 자리의 읽지 못한 수의 칸 → 까닭 글, 고치면 뗌 — 630차)'],
  'railview.ts': [1, 'describedby 1(서랍과 레일의 읽지 못한 수의 칸 → 까닭 글, 고치면 뗌)'],
  // 621차: 다시 만들기
  'remakeview.ts': [2, 'for 1(다시 만든 날의 칸) · describedby 1(잘못된 칸 → 까닭 글, 다시 그리면 뗌)'],
  'quoteview.ts': [1, 'describedby 1(견적서의 읽지 못한 값의 칸 → 까닭 글, 고치면 뗌)'],
  'goodsview.ts': [4, 'describedby 4(철물 목록의 줄마다 셀지 고르는 칸, 597차 세는 층의 머리와 소품의 칸, 627차 나무 조각의 칸 → 그 줄의 이름)'],
  'labelview.ts': [1, 'describedby 1(이름표 인쇄의 잘못 친 칸 → 까닭 글, 고치면 뗌)'],
  // 592차
  'furnview.ts': [1, 'describedby 1(가구 나누기의 잘못 친 번호 칸 → 까닭 글, 고치면 뗌)'],
  'packview.ts': [1, 'describedby 1(작업 묶음에 넣을 가구 번호 칸 → 까닭 글, 고치면 뗌)'],
  // 601차
  'shopview.ts': [5, 'labelledby 2(작업장 화면의 상자 → 제목, 619차 이름표에서 찾은 한 장 → 그 이름) · describedby 2(없는 번호의 칸 → 까닭 글, 고치면 뗌 · 619차 더할 단계의 이름 → 까닭 글) · for 1(이름표의 번호)'],
  // 588차
  'drawview.ts': [1, 'describedby 1(가공 도면 인쇄의 잘못 친 부품 번호 칸 → 까닭 글, 고치면 뗌)'],
  // 579차
  'barview.ts': [1, 'describedby 1(각재 자르기의 잘못 친 칸 → 까닭 글, 고치면 뗌)'],
  // 575차
  'edgeview.ts': [1, 'describedby 1(엣지 테이프의 두께를 잘못 친 칸 → 까닭 글, 고치면 뗌)'],
  // 565차
  // 612차 +1: 켜는 차례의 톱의 한계
  'setsview.ts': [1, 'describedby 1(틀의 못 받은 칸 → 까닭 글, 고치면 다시 그리며 없앰)'],
  'resizeview.ts': [1, 'describedby 1(크기를 바꾼 가구의 못 받은 칸 → 까닭 글, 고치면 다시 그리며 없앰)'],
  'runview.ts': [2, 'describedby 2(우리 장으로 벽 채우기의 못 읽은 길이 → 까닭 글. 칸을 그릴 때와 친 다음, 고치면 뗌)'],
  'fitview.ts': [2, 'describedby 2(현장 벽에 맞추기의 못 읽은 길이 → 까닭 글. 칸을 그릴 때와 친 다음, 고치면 뗌)'],
  'finishview.ts': [3, 'describedby 3(마감 바꿔 보기의 못 읽은 재료의 값과 안의 금액, 616차 그림이 덮는 크기 → 까닭 글, 고치면 다시 그리며 없앰)'],
  'nestview.ts': [2, 'describedby 2(재단 배치의 잘못 친 칸 → 까닭 글, 고치면 뗌 · 톱의 한계의 못 받은 칸 → 까닭 글, 고치면 다시 그리며 없앰)'],
  'openurl.ts': [4, 'labelledby 1(파일 주소 창 — 유입 ④-1) · describedby 3(주소 칸 → 안내 글, 받지 않는 주소면 안내 글·까닭 글, 고치면 안내 글로)'],
  'panel.ts': [5, 'describedby 2(받기 실패 다시 시도·기록 줄 복사) · labelledby 2(묶음 절·탭 몸통) · controls 1(패널 탭)'],
  'shortcuts.ts': [2, 'labelledby 2(단축키 창·본문 영역)'],
  'vcb.ts': [2, 'describedby 1(측정값 칸 → 알림 글) · for 1(측정값 칸 이름표)'],
};
/** 속성마다 두는 줄 수(합 30 — 592차 가구 번호 칸 둘 +2,  유입 ④-1 파일 주소 창 +4, 503차 여는 동안 영역 +1, 565차 재단 배치 칸 +1, 571차 이름표 칸 +1, 579차 각재 자르기 칸 +1, 588차 가공 도면의 번호 칸 +1) */
const BY_ATTR: Record<string, number> = { 'aria-labelledby': 9, 'aria-describedby': 62, 'aria-controls': 4, 'aria-owns': 1, for: 4 };
/** 파일마다 [id를 만드는 줄 수, 만드는 id] */
const MAKES: Record<string, [number, string]> = {
  // 503차: busy-bar(여는 중 덮개의 진행 막대 — 덮개는 늘 하나)
  'app.ts': [6, 'view-tools · measure-log · recent-title · recent-N(차례) · notice-title · busy-bar'],
  'infotab.ts': [2, 'outline-search · defs-N(차례)'],
  'measure.ts': [1, 'measure-lockmenu'],
  'barview.ts': [1, 'bar-error · pool-bar-error(판 부품 탭의 각재 자르기와 모은 현장의 각재 — 저마다 하나)'],
  'matchview.ts': [1, 'match-error-N(무늬를 이을 묶음의 까닭 — 묶음마다 하나)'],
  'drawview.ts': [1, 'draw-error · pool-draw-error(판 부품 탭의 가공 도면 인쇄와 모은 현장의 가공 도면 — 저마다 하나)'],
  'furnview.ts': [1, 'furn-error(판 부품 탭의 가구 나누기 — 하나)'],
  'packview.ts': [1, 'pack-error(판 부품 탭의 작업 묶음 — 하나)'],
  'recut.ts': [1, 'recut-error(판 부품 탭의 이미 자른 개수 — 하나)'],
  'costview.ts': [2, 'cost-error(재료비의 읽지 못한 값의 까닭), cost-열쇠(줄의 이름 — 줄마다 하나)'],
  'installview.ts': [1, 'put-error(판 부품 탭의 설치도 — 하나)'],
  'stockview.ts': [3, 'stock-error · pool-stock-error(발주 목록의 까닭 — 저마다 하나) · -sites · -shops-열쇠(이름을 골라 넣을 목록 — list가 가리킴)'],
  'poolview.ts': [2, 'pool-price-error(여러 현장의 원판 값 — 하나) · pool-price-N(줄의 이름 — 차례)'],
  'loadview.ts': [1, 'load-error(판 부품 탭의 포장과 출고 — 하나)'],
  'leadview.ts': [1, 'lead-error(공정 시간과 납기의 까닭 — 묶음에 하나)'],
  'paintview.ts': [1, 'paint-error(칠하기의 까닭 — 묶음에 하나)'],
  'hingeview.ts': [1, 'hinge-error(문의 경첩과 쇼바의 까닭 — 묶음에 하나)'],
  'routeview.ts': [1, 'route-error와 pool-route-error(라우터 프로그램의 까닭 — 판 부품 탭과 모은 현장에 저마다 하나)'],
  'topview.ts': [1, 'top-error(상판을 나누고 잇기의 까닭 — 묶음에 하나)'],
  'holeview.ts': [1, 'hole-error(콘센트와 전선 구멍의 까닭 — 묶음에 하나)'],
  'hangview.ts': [1, 'hang-error(벽에 다는 장의 고정의 까닭 — 묶음에 하나)'],
  'rowview.ts': [1, 'row-error(이어진 장의 폭 나누기의 까닭 — 묶음에 하나, 634차)'],
  'frontview.ts': [1, 'front-error(앞판의 줄과 틈 맞추기의 까닭 — 묶음에 하나, 636차)'],
  'insideview.ts': [1, 'inside-error(장 안의 선반 · 서랍 · 칸막이의 까닭 — 묶음에 하나, 638차)'],
  'doorview.ts': [1, 'door-error(짠 문의 홈과 장부의 까닭 — 묶음에 하나, 637차)'],
  'dropview.ts': [1, 'drop-error(위에서 놓는 기구의 까닭 — 묶음에 하나, 633차)'],
  'lightview.ts': [3, 'light-error(가구 속의 조명의 까닭 — 묶음에 하나) — 나머지 둘은 새 조명과 안정기의 기억에 적는 판의 표라 쪽에 두는 id가 아님'],
  'nicheview.ts': [1, 'niche-error(가전이 들어갈 자리의 까닭 — 묶음에 하나)'],
  'railview.ts': [1, 'rail-error(서랍과 레일의 까닭 — 묶음에 하나)'],
  'remakeview.ts': [2, 'redo-day · redo-error(작업장 화면의 다시 만들기 — 한 번에 하나만 열린다)'],
  'quoteview.ts': [1, 'quote-error(판 부품 탭의 견적서 — 하나)'],
  'goodsview.ts': [1, 'goods-N(판 부품 탭의 철물 목록의 줄 이름 — 줄마다 하나)'],
  'edgeview.ts': [1, 'edge-error-N(판 부품 탭의 엣지로 고른 재질마다 하나 — 차례)'],
  'labelview.ts': [1, 'label-error · pool-label-error(판 부품 탭의 이름표 인쇄와 모은 현장의 이름표 — 저마다 하나. 그림의 label-shape-N은 HTML 글 속)'],
  'setsview.ts': [1, 'sets-error(철물 구멍의 틀의 까닭 — 묶음에 하나)'],
  'resizeview.ts': [1, 'resize-error(크기를 바꾼 가구의 까닭 — 묶음에 하나)'],
  'runview.ts': [1, 'run-error(우리 장으로 벽 채우기의 까닭 — 묶음에 하나)'],
  'fitview.ts': [1, 'fit-error(현장 벽에 맞추기의 까닭 — 묶음에 하나)'],
  'finishview.ts': [1, 'finish-error(마감 바꿔 보기의 까닭 — 묶음에 하나)'],
  'nestview.ts': [2, 'nest-error · pool-nest-error와 saw-error · pool-saw-error(판 부품 탭의 재단 배치와 모은 현장의 배치 — 저마다 하나)'],
  'shopview.ts': [5, 'shop-title · shop-no · shop-error · shop-one-name(작업장 화면 — 한 번에 하나만 열린다) · shop-stage-error(「작업장」 묶음의 단계 더하기 — 탭에 하나)'],
  'openurl.ts': [3, 'ou-title · ou-error · ou-hint(파일 주소 창 — 한 번에 하나만 열린다)'],
  'panel.ts': [6, 'load-fail-N(차례) · psec-N(차례) · pbody · side-panel · ptab-<탭> · ml-line-<줄>'],
  'shortcuts.ts': [1, 'sc-title'],
  'vcb.ts': [2, 'vcb-N(차례) · vcb-N-msg'],
};
/** 앱이 만드는 id 이름(차례 꼴은 앞 조각) — site-kit id와 겹치지 않아야 */
const APP_IDS = ['app', 'view-tools', 'measure-log', 'recent-title', 'recent-', 'notice-title', 'busy-bar', 'outline-search', 'defs-', 'measure-lockmenu', 'load-fail-', 'psec-', 'pbody', 'side-panel', 'ptab-', 'ml-line-', 'sc-title', 'vcb-', 'ou-title', 'ou-hint', 'ou-error', 'nest-error', 'recut-error', 'goods-', 'cost-error', 'cost-', 'bar-error', 'edge-error-', 'label-error', 'label-shape-', 'draw-error', 'furn-error', 'pack-error', 'shop-title', 'shop-no', 'shop-error', 'quote-error', 'load-error', 'put-error', 'match-error-'];
/** site-kit이 만드는 id(언어 메뉴 — 언어 단추 aria-controls, 방문 통계 상자 — 지우고 다시 만듦, 통계 스크립트) */
const SITE_KIT_IDS = ['language-menu', 'opencad-analytics-choice', 'opencad-ga4'];

describe('340차 (가) id 참조 표', () => {
  it('속성을 두는 줄 70(40파일)·id를 만드는 줄 62(40파일)이 표 그대로, site-kit id와 앱 id가 겹치지 않음', () => {
    const c = checker();
    const refs: Record<string, number> = {};
    const makes: Record<string, number> = {};
    const attrs: Record<string, number> = {};
    for (const f of readdirSync(join(ROOT, 'src/app')).filter((x: string) => x.endsWith('.ts'))) {
      for (const l of read(`src/app/${f}`).split('\n')) {
        if (COMMENT.test(l)) continue;
        const r = REF.exec(l);
        if (r) {
          refs[f] = (refs[f] ?? 0) + 1;
          const a = r[1] ?? r[2] ?? r[3] ?? r[4]!;
          const k = a === 'htmlFor' ? 'for' : a;
          attrs[k] = (attrs[k] ?? 0) + 1;
        }
        if (MAKE.test(l)) makes[f] = (makes[f] ?? 0) + 1;
      }
    }
    for (const [name, got, want] of [
      ['두는 줄', refs, REFS],
      ['만드는 줄', makes, MAKES],
    ] as const)
      for (const k of new Set([...Object.keys(got), ...Object.keys(want)]))
        c.see(`${name} ${k}: ${got[k] ?? 0}줄 — 표 ${want[k]?.[0] ?? 0}줄(${want[k]?.[1] ?? '새 자리 — (나)에 그 상태를 더한다'})`, got[k] === want[k]?.[0]);
    c.see(`속성마다 ${JSON.stringify(attrs)} — 표 ${JSON.stringify(BY_ATTR)}`, JSON.stringify(Object.entries(attrs).sort()) === JSON.stringify(Object.entries(BY_ATTR).sort()));
    // index.html은 앱 뿌리 하나(#app)만, 가리키는 속성 0
    const html = read('index.html');
    c.see('index.html id가 #app 하나가 아님', JSON.stringify(html.match(/\sid="[^"]*"/g)) === JSON.stringify([' id="app"']));
    c.see('index.html에 id를 가리키는 속성', !/\s(?:aria-(?:labelledby|describedby|controls|owns|activedescendant)|for|list|headers|form)="/.test(html));
    // (다) site-kit이 만드는 id(읽기만) — 표 그대로, 앱 id·앞 조각과 겹치지 않음
    const kit = ['node_modules/opencad-site-kit/i18n/language-menu.ts', 'node_modules/opencad-site-kit/analytics/analytics.ts'].flatMap((f) => [...read(f).matchAll(/\.id = '([^']+)'/g)].map((m) => m[1]!));
    c.see(`site-kit id ${JSON.stringify(kit.sort())} — 표 ${JSON.stringify(SITE_KIT_IDS)}`, JSON.stringify(kit.sort()) === JSON.stringify(SITE_KIT_IDS));
    for (const id of kit) c.see(`(다) site-kit id 「${id}」가 앱 id와 겹침`, !APP_IDS.some((a) => (a.endsWith('-') ? id.startsWith(a) : id === a)));
    expect(c.bad, c.bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── (나) 판정 ─────────────────────────

const REF_ATTRS = ['aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns', 'aria-activedescendant', 'aria-errormessage', 'aria-details', 'for', 'list', 'headers', 'form', 'popovertarget'];
/** 레이블을 받는 요소(HTML labelable — 이 앱이 쓰는 것) */
const LABELABLE = 'button, input:not([type="hidden"]), meter, output, progress, select, textarea';
/** 숨었는지(hidden 속성·인라인 display:none 조상 — jsdom은 앱 CSS를 읽지 않는다) */
function hiddenEl(el: Element): boolean {
  for (let e: Element | null = el; e; e = e.parentElement) if (e.hasAttribute('hidden') || (e as HTMLElement).style?.display === 'none') return true;
  return false;
}
const brief = (el: Element): string => {
  const cls = el.getAttribute('class')?.trim().split(/\s+/)[0];
  return `${el.localName}${el.id ? `#${el.id}` : cls ? `.${cls}` : ''}`;
};
/** 차례 번호는 N으로(시험 차례에 따라 달라지는 수) */
const norm = (s: string): string => s.replace(/\d+/g, 'N');

interface Audit {
  bad: string[];
  /** ⑥ 보이는 칸 → 숨은 대상 */
  hidden: string[];
  /** 가리킨 id 수 */
  refs: number;
}
/** 문서 전체 ①~④·⑥ */
function audit(state: string, doc: Document = document): Audit {
  const bad: string[] = [];
  const hidden: string[] = [];
  const byId = new Map<string, Element[]>();
  for (const el of doc.querySelectorAll('[id]')) byId.set(el.id, [...(byId.get(el.id) ?? []), el]);
  for (const [id, els] of byId) if (els.length > 1) bad.push(`${state}: ① id 「${id}」 ${els.length}개(${els.map(brief).join(' · ')})`);
  let refs = 0;
  const owner = new Map<string, Element>();
  for (const attr of REF_ATTRS)
    for (const el of doc.querySelectorAll(`[${attr}]`))
      for (const id of (el.getAttribute(attr) ?? '').split(/\s+/).filter(Boolean)) {
        refs++;
        const t = byId.get(id) ?? [];
        if (t.length !== 1) {
          bad.push(`${state}: ② ${brief(el)} ${attr}="${id}" — 대상 ${t.length}`);
          continue;
        }
        const target = t[0]!;
        if (!hiddenEl(el) && hiddenEl(target)) hidden.push(norm(`${brief(el)} ${attr} → #${id}`));
        if (attr === 'aria-activedescendant') {
          const scope = [el, ...['aria-controls', 'aria-owns'].flatMap((a) => (el.getAttribute(a) ?? '').split(/\s+/).filter(Boolean).map((i) => doc.getElementById(i)))];
          if (!scope.some((s) => s && s !== target && s.contains(target))) bad.push(`${state}: ③ ${brief(el)} activedescendant #${id}가 그 위젯·controls·owns 대상 밖`);
        }
        if (attr === 'aria-owns') {
          if (target.contains(el)) bad.push(`${state}: ③ ${brief(el)} owns #${id}가 주인의 조상`);
          const prev = owner.get(id);
          if (prev && prev !== el) bad.push(`${state}: ③ #${id}를 ${brief(prev)}·${brief(el)} 둘이 owns`);
          owner.set(id, el);
        }
        if (attr === 'for' && el.localName === 'label' && !target.matches(LABELABLE)) bad.push(`${state}: ④ label for="${id}" 대상 ${brief(target)}는 레이블을 받지 못함`);
      }
  for (const a of doc.querySelectorAll('a[href^="#"]')) {
    const id = decodeURIComponent(a.getAttribute('href')!.slice(1));
    if (!id) continue;
    refs++;
    if ((byId.get(id)?.length ?? 0) !== 1) bad.push(`${state}: ② ${brief(a)} href="#${id}" — 대상 ${byId.get(id)?.length ?? 0}`);
  }
  return { bad, hidden: hidden.sort(), refs };
}

describe('340차 스스로 확인 — 어김을 만든 작은 DOM에서 판정이 잡는다', () => {
  it('없는 id·겹친 id·위젯 밖 activedescendant·둘이 owns·레이블 못 받는 for·없는 쪽 안 href · 숨은 대상은 어김 아님', () => {
    // 앱이 선 문서는 건드리지 않는다(파일 위 beforeAll이 먼저 돈다) — 따로 만든 문서에서
    const small = document.implementation.createHTMLDocument('작은 DOM');
    small.body.innerHTML =
      '<div id="x"></div><div id="x"></div><button aria-describedby="nope">가</button><div role="listbox" aria-activedescendant="o1"></div><div id="o1"></div>' +
      '<div aria-owns="w"></div><div aria-owns="w"></div><div id="w"></div><label for="d">나</label><div id="d"></div><a href="#none">다</a>' +
      '<input aria-describedby="h"><span id="h" hidden>숨은 설명</span>';
    const r = audit('작은 DOM', small);
    expect(r.bad).toEqual([
      '작은 DOM: ① id 「x」 2개(div#x · div#x)',
      '작은 DOM: ② button aria-describedby="nope" — 대상 0',
      '작은 DOM: ③ #w를 div·div 둘이 owns',
      '작은 DOM: ③ div activedescendant #o1가 그 위젯·controls·owns 대상 밖',
      '작은 DOM: ④ label for="d" 대상 div#d는 레이블을 받지 못함',
      '작은 DOM: ② a href="#none" — 대상 0',
    ]);
    expect(r.hidden).toEqual(['input aria-describedby → #h']);
    expect(r.refs).toBe(7);
    // 고친 꼴은 0(대상 하나·위젯 안·주인 하나·input을 가리키는 label)
    small.body.innerHTML =
      '<button aria-describedby="t">가</button><p id="t">설명</p><div role="listbox" aria-activedescendant="o1"><div id="o1" role="option">하나</div></div>' +
      '<div aria-owns="w"></div><div id="w"></div><label for="i">나</label><input id="i">';
    expect(audit('고친 꼴', small)).toEqual({ bad: [], hidden: [], refs: 4 });
  });
});

// ───────────────────────── 실제 앱 틀(landmarks338 꼴) ─────────────────────────

const WIDE = { w: 1280, h: 800, coarse: false };
const scr = { ...WIDE };
function feature(f: string): boolean {
  const w = /^\(max-width:\s*([\d.]+)px\)$/.exec(f);
  if (w) return scr.w <= Number(w[1]);
  const hh = /^\(max-height:\s*([\d.]+)px\)$/.exec(f);
  if (hh) return scr.h <= Number(hh[1]);
  if (f === '(pointer: coarse)') return scr.coarse;
  return false;
}
const evalQuery = (q: string): boolean => q.split(',').some((alt) => alt.trim().split(/\s+and\s+/).every((f) => feature(f.trim())));
type MqlListener = (e: { matches: boolean; media: string }) => void;
/** matchMedia 흉내(화면은 넓은 화면 하나 — change는 내지 않는다) */
class FakeMql {
  onchange: MqlListener | null = null;
  constructor(readonly media: string) {}
  get matches(): boolean {
    return evalQuery(this.media);
  }
  addEventListener(): void {}
  removeEventListener(): void {}
  addListener(): void {}
  removeListener(): void {}
  dispatchEvent(): boolean {
    return true;
  }
}

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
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

interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { active: boolean; dispose(): void } | null;
  menu: HTMLElement | null;
  recentCard: HTMLElement;
  recentList: HTMLElement;
  shortcutsClose: (() => void) | null;
  els: { viewBtn: HTMLButtonElement; moreBtn: HTMLButtonElement; secMenuBtn: HTMLButtonElement; themeBtn: HTMLButtonElement; measureLogBtn: HTMLButtonElement; notice: HTMLElement };
  panel: { el: HTMLElement; body: HTMLElement; show(d: SkpDoc | null): void };
  recentRow(e: { id: string; name: string; size: number; time: number }, now: number): HTMLElement;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  toggleMeasure(on?: boolean): void;
  setMeasureMode(m: null): void;
  onMeasure(m: { kind: 'tape'; a: number[]; b: number[]; distance: number; dx: number; dy: number; dz: number }): void;
  savePng(): void;
  openShortcuts(): void;
  closeMenu(): void;
  showNotice(kind: 'warn' | 'error' | 'info', title: string, text: string): boolean;
  loadFailed(name: string, retry: () => unknown, error: unknown, key?: string): void;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);

/**
 * ⑥ 상태마다 숨은 대상(보이는 칸 → hidden 요소 — 차례 번호는 N). 어김 아님: 접근 이름·설명 계산은 숨은 대상의 글도 쓴다(accname 2.C·aria-describedby),
 * aria-controls는 닫힌 펼침·메뉴를 가리키는 꼴(APG Disclosure·Menu Button). 바뀌면 .runtime 표와 함께 고친다
 */
const LANG_MENU = 'button.language-trigger aria-controls → #language-menu';
const VCB_MSG = 'input#vcb-N aria-describedby → #vcb-N-msg';
/** 본 상태(차례대로) */
const STATES = [
  '시작 화면',
  '시작 화면 · 최근 문서(두 번 그림)',
  '예제 모형 · 장면 탭',
  '장면 바꿈',
  '패널 · 태그·재질 탭(두 번 그림)',
  '패널 · 구성 탭(두 번 그림)',
  '패널 · 선택 탭(두 번 그림)',
  '패널 · 정보 탭(두 번 그림)',
  '패널 · 받기 실패 글 둘',
  '측정 띠 · 기록 둘 · 기록 펼침',
  '메뉴 · 표준 뷰',
  '메뉴 · 보기 설정(닫았다 다시)',
  '메뉴 · 단면 보기',
  '메뉴 · 앱 설정(닫았다 다시)',
  '언어 메뉴',
  '그림 저장 창(닫았다 다시)',
  '단축키 창(닫았다 다시)',
  '알림 셋 잇달아',
  '영어 · 패널 구성 탭',
];
/** 닫힌 언어 메뉴(site-kit — 언어 메뉴를 연 상태만 보임)·측정값 칸의 숨은 알림 글(측정 띠가 보일 때 — 고칠 것이 없으면 비어 숨음) */
const HIDDEN: Record<string, string[]> = Object.fromEntries(STATES.map((s) => [s, s === '언어 메뉴' ? [] : s.startsWith('측정 띠') ? [LANG_MENU, VCB_MSG] : [LANG_MENU]]));

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let dispose: (() => void) | undefined;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — landmarks338과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist'), import('../../src/app/scenecam'), import('../../src/app/shortcuts'), import('../../src/app/exporter')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (q: string) => new FakeMql(q));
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
  // 받기 실패 알림(loadFailed)은 까닭을 콘솔에 남긴다 — 시험 출력에 내지 않는다
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  undo.push(() => quiet.mockRestore());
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
  dispose = await installLocalization(root);
  await settle();
});
afterAll(() => {
  a?.shortcutsClose?.();
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: matchMedia·그림 틀·ResizeObserver 가짜를 되돌린다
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

describe('340차 실제 앱 — 상태마다 ①~⑥', () => {
  it('시작 화면·최근 문서·예제 모형·장면·패널 탭 넷·받기 실패 글·측정 띠·메뉴 넷·언어 메뉴·그림 저장·단축키 창·알림 셋·영어', async () => {
    const c = checker();
    const errs = uncaught.length;
    const seen: Record<string, string[]> = {};
    const refs: Record<string, number> = {};
    const take = (state: string): void => {
      const r = audit(state);
      for (const b of r.bad) c.see(b, false);
      seen[state] = r.hidden;
      refs[state] = r.refs;
    };
    /** ⑤ 짝: 줄마다 단추의 설명이 같은 줄의 글(다시 그려도 제 줄) */
    const pairs = (state: string, row: string, btn: string, text: string): void => {
      const rows = [...document.querySelectorAll(row)];
      c.see(`${state}: 시험 틀 — 줄 ${rows.length}`, rows.length >= 2);
      for (const r of rows) c.see(`${state}: ⑤ ${btn} 설명이 제 줄 글이 아님`, !!r.querySelector(text)?.id && r.querySelector(btn)?.getAttribute('aria-describedby') === r.querySelector(text)!.id);
    };

    // 1. 시작 화면 · 최근 문서 두 번 그림(jsdom엔 IndexedDB가 없어 줄을 앱 함수로 그려 넣는다 — 그릴 때마다 새 차례 id)
    take('시작 화면');
    const now = Date.now();
    const rows = (): HTMLElement[] => [a.recentRow({ id: '가.skp:100', name: '가.skp', size: 100, time: now - 60_000 }, now), a.recentRow({ id: '가.skp:200', name: '가.skp', size: 200, time: now - 120_000 }, now)];
    a.recentCard.hidden = false;
    a.recentList.replaceChildren(...rows());
    a.recentList.replaceChildren(...rows());
    take('시작 화면 · 최근 문서(두 번 그림)');
    pairs('최근 문서', '.recent-row', '.recent-del', '.recent-open');
    a.recentList.replaceChildren();
    a.recentCard.hidden = true;

    // 2. 예제 모형(장면 여럿) · 장면 바꿈
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    const d = createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
    await a.setDoc(d);
    a.setPanelOpen(false);
    await settle();
    take('예제 모형 · 장면 탭');
    const tabs = [...document.querySelectorAll<HTMLButtonElement>('.scene-list [role="tab"]')];
    c.see(`시험 틀: 장면 탭 ${tabs.length}`, tabs.length > 1);
    tabs[1]?.click();
    await settle();
    take('장면 바꿈');

    // 3. 패널 탭 넷(탭마다 두 번 그림 — 차례 id·고정 id가 겹치지 않는지) · 받기 실패 글 둘(같은 몸통에 — 앱이 다시 그리는 동안 떨어지기 전 꼴)
    a.setPanelOpen(true);
    for (const [tab, state] of [
      ['tags', '패널 · 태그·재질 탭'],
      ['outline', '패널 · 구성 탭'],
      ['entity', '패널 · 선택 탭'],
      ['info', '패널 · 정보 탭'],
    ] as const) {
      d.panelTab = tab;
      a.panel.show(d);
      a.panel.show(d);
      await settle();
      c.see(`시험 틀: ${state} 고름`, document.querySelector('.ptabs [aria-selected="true"]')?.id === `ptab-${tab}`);
      take(`${state}(두 번 그림)`);
    }
    const { loadFail } = await import('../../src/app/panel');
    a.panel.body.append(...loadFail(a.panel.body, () => {}, '구성'), ...loadFail(a.panel.body, null, '정보'));
    take('패널 · 받기 실패 글 둘');
    a.panel.show(d);
    await settle();

    // 4. 측정 띠: 기록 둘(패널 아래 띠의 줄 복사 — 제 줄을 가리킴) · 측정 띠 기록 펼침(aria-controls)
    a.toggleMeasure(true);
    await until(() => !!a.measureTool?.active, '줄자 켜기');
    a.onMeasure({ kind: 'tape', a: [0, 0, 0], b: [300, 400, 1200], distance: 1300, dx: 300, dy: 400, dz: 1200 });
    a.onMeasure({ kind: 'tape', a: [0, 0, 0], b: [1000, 0, 0], distance: 1000, dx: 1000, dy: 0, dz: 0 });
    await settle();
    a.els.measureLogBtn.click();
    await settle();
    c.see('시험 틀: 측정 기록 펼침', a.els.measureLogBtn.getAttribute('aria-expanded') === 'true');
    take('측정 띠 · 기록 둘 · 기록 펼침');
    pairs('측정 기록', '.ml-line', '.ml-copy-btn', 'span[id]');
    a.els.measureLogBtn.click();
    a.setMeasureMode(null);
    a.setPanelOpen(false);
    await settle();

    // 5. 메뉴 넷(보기 설정·앱 설정은 닫았다 다시 — 열 때마다 새로 만든다)
    for (const [btn, state, again] of [
      [a.els.viewBtn, '메뉴 · 표준 뷰', false],
      [a.els.moreBtn, '메뉴 · 보기 설정(닫았다 다시)', true],
      [a.els.secMenuBtn, '메뉴 · 단면 보기', false],
      [a.els.themeBtn, '메뉴 · 앱 설정(닫았다 다시)', true],
    ] as const) {
      btn.click();
      await until(() => !!a.menu, state);
      if (again) {
        btn.click();
        await until(() => !a.menu, `${state} 닫힘`);
        btn.click();
        await until(() => !!a.menu, `${state} 다시`);
      }
      take(state);
      a.closeMenu();
      await settle();
    }
    const trigger = document.querySelector<HTMLButtonElement>('.language-trigger')!;
    trigger.click();
    await settle();
    c.see('시험 틀: 언어 메뉴 열림', trigger.getAttribute('aria-expanded') === 'true');
    take('언어 메뉴');
    trigger.click();
    await settle();

    // 6. 그림 저장 창 · 단축키 창(닫았다 다시)
    a.savePng();
    await until(() => !!document.querySelector('.export-dialog'), '그림 저장 창');
    a.savePng();
    await until(() => !document.querySelector('.export-dialog'), '그림 저장 창 닫힘');
    a.savePng();
    await until(() => !!document.querySelector('.export-dialog'), '그림 저장 창 다시');
    await settle();
    take('그림 저장 창(닫았다 다시)');
    a.savePng();
    await settle();
    a.openShortcuts();
    await until(() => !!a.shortcutsClose, '단축키 창');
    a.shortcutsClose!();
    a.openShortcuts();
    await until(() => !!a.shortcutsClose, '단축키 창 다시');
    await settle();
    take('단축키 창(닫았다 다시)');
    a.shortcutsClose!();
    await settle();

    // 7. 알림 셋 잇달아(경고 → 받기 실패 둘 — 상자 하나를 비우고 다시 채운다, 다시 시도의 설명은 제목)
    a.showNotice('warn', '경고 제목', '경고 글');
    a.loadFailed('측정 도구', () => {}, new Error('하나'), 'measure');
    a.loadFailed('키보드 바로 가기', () => {}, new Error('둘'));
    await settle();
    c.see('시험 틀: 알림 다시 시도', !!a.els.notice.querySelector('[aria-describedby="notice-title"]'));
    take('알림 셋 잇달아');
    (a.els.notice.lastElementChild as HTMLElement).click();
    await settle();

    // 8. 영어 · 패널 구성 탭(번역층이 다시 그려도 id 그대로)
    a.setPanelOpen(true);
    d.panelTab = 'outline';
    a.panel.show(d);
    await settle();
    (document.querySelector('.language-list [data-language="en"]') as HTMLButtonElement).click();
    await until(() => document.documentElement.lang === 'en', '영어로 바뀜');
    await settle();
    take('영어 · 패널 구성 탭');

    for (const [s, n] of Object.entries(refs)) c.see(`시험 틀: ${s} 가리킨 id ${n}`, n > 0);
    c.see(`⑥ 숨은 대상 ${JSON.stringify(seen)} — 표 ${JSON.stringify(HIDDEN)}`, JSON.stringify(seen) === JSON.stringify(HIDDEN));
    c.see(`시험 틀: 본 상태 ${JSON.stringify(Object.keys(seen))} — 표 ${STATES.length}`, JSON.stringify(Object.keys(seen)) === JSON.stringify(STATES));
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
