// @vitest-environment jsdom
/**
 * 346차 (A): 보이는 머리글 감사(WCAG 1.3.1 정보와 관계 — 2.4.6·2.4.10과 맞물림, NC 332·STEP 343·DWG 454차와 같은 주제).
 * 눈에 머리로 보이는 글(대화 상자 제목·판 머리·묶음 이름)이 화면 낭독기에도 머리글(h1~h6 또는 role=heading + aria-level)인지 — 아니면 H 키·로터로 그 묶음을 찾지 못한다 —,
 * 반대로 머리글이 아닌 글(단추 글·값 글)이 머리글로 매겨지지 않았는지 본다(표 .runtime/r346/heading-table.md).
 * (가) 정적 표: src의 머리글을 만드는 자리(h('hN'·role: 'heading')와 머리 꼴 class 줄(그 줄이 머리글을 만드는지 — 아니면 KEEP 까닭).
 * (나) 실제 앱(jsdom — 넓은 손가락 화면, names316 꼴)의 상태 열여섯(처음 화면·최근 문서, 모형 열림, 패널 탭 넷과 속성 사전, 측정 기록, 메뉴 넷, 단축키 창, 그림 저장 창,
 *     알림, 여는 중)마다 ① 닿는 머리글(hidden·inert·aria-hidden 밖 — 앱 뿌리와 대화 상자만, 코어 3D 보기 안은 셈 밖) 표, ② 보이는 머리 꼴 칸(class에 head·title·caption·legend·brand,
 *     b·strong·legend·caption) 가운데 머리글도 아니고 머리글을 품지도 않는 것(KEEP 까닭 밖), ③ 누르는 칸 안 머리글·글자 없는 값 글 머리글, ④ 빈 머리글·잇단 같은 단계 같은 글·
 *     단계 없는 role=heading, ⑤ 대화 상자 이름과 그 제목 머리글(표에만).
 * 고친 것: 그림 저장 상자 제목(ex-head — 2단계, 단축키 창 h2와 같은 대화 상자 단계)·측정 띠 기록 머리(ml-head — 3단계, 패널 절 h3과 같은 모형 화면 단계)에 role=heading.
 * 모형 화면이 h1·h2 없이 h3로 시작하는 것·단계 뜀은 사용자 결정 거리(names316 (다)가 지킴). 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 앱 시계를 비운다(18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi, type MockInstance } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { tapeResult } from '../../src/app/measure';
import { attrSection } from '../../src/app/attrview';
import { attributeDicts } from '../../src/app/entity';
import type { RecentEntry } from '../../src/app/recent';

// ───────────────────────── (가) 정적 표 ─────────────────────────

/** src(파일마다): 머리글을 만드는 자리 수 — h('hN'와 role: 'heading' */
const MAKES: Record<string, Record<string, number>> = {
  'src/app/app.ts': { h1: 1, h2: 1, heading: 1 },
  'src/app/attrview.ts': { h3: 1 },
  'src/app/exporter.ts': { heading: 1 },
  // 559차: 3D 파일 저장 창(그림 저장 창과 같은 비모달 제목)
  'src/app/exportmesh.ts': { heading: 1 },
  // 565차: 재단 배치 — 앉히지 못한 부품·원판마다(묶음 제목 h3 아래)
  // 591차: 작업 묶음에 넣을 쪽의 하나뿐인 h1
  'src/app/nestview.ts': { h1: 1, h4: 2 },
  // 579차: 각재 자르기 — 원재마다의 배치도과 원재보다 긴 각재(판 부품 탭의 h3 묶음 아래). 581차: 맞대지 않은 각재, 그리고 인쇄 쪽의 하나뿐인 h1과 그 아래 둘
  'src/app/barview.ts': { h1: 1, h4: 5 },
  // 586차: 가공 합계 — 합계에 들지 않은 것과 갈래마다(판 부품 탭의 h3 묶음 아래)
  // 591차: 작업 묶음에 넣을 쪽의 하나뿐인 h1과 그 아래 둘
  'src/app/worksview.ts': { h1: 1, h4: 4 },
  // 591차: 작업 묶음의 첫 쪽과 부품표(인쇄할 때만 — 쪽의 하나뿐인 머리글)
  'src/app/packview.ts': { h1: 2, h4: 1 },
  // 596차 +1: 가구마다의 부품표 아래의 철물(h4). 철물 목록의 인쇄 쪽의 하나뿐인 h1
  // 631차 +1: 발주에 넣은 벽 고정
  'src/app/goodsview.ts': { h1: 1, h4: 1 },
  // 598차: 재료비 셈의 갈래들(h4)과 인쇄 쪽의 하나뿐인 h1, 그 아래의 표마다의 h4
  // 621차 +1: 다시 만드느라 더 든 것
  'src/app/costview.ts': { h1: 1, h4: 9 },
  // 608차: 설치도 — 탭의 묶음 안의 「놓는 차례」, 인쇄하는 표의 제목. 작업장 화면의 「설치할 것」은 shopview.ts +1
  // 609차 +1: 작업 묶음에 넣을 쪽마다의 하나뿐인 h1
  'src/app/installview.ts': { h1: 2, h4: 1 },
  // 609차: 여러 현장 — 인쇄하는 첫 쪽의 제목과 그 아래의 현장마다의 부품표
  // 610차 +1: 현장마다의 재료비의 갈래. 발주 목록 — 탭의 묶음 안의 「살 것」 · 「샀고 아직 오지 않은 것」 · 장부의 갈래(h4)와 사는 곳(h5), 발주서의 쪽마다 하나뿐인 h1
  'src/app/poolview.ts': { h1: 1, h4: 2 },
  'src/app/stockview.ts': { h1: 1, h4: 3, h5: 1 },
  // 611차: 나란한 문짝의 무늬 잇기 — 「원판에 앉히기」의 접는 묶음 안의 「이을 만한 것」
  'src/app/matchview.ts': { h4: 1 },
  // 606차: 포장과 출고 — 탭의 묶음 안의 「묶음」, 인쇄하는 출고 목록의 제목. 작업장 화면의 「실을 묶음」은 shopview.ts +1
  'src/app/loadview.ts': { h4: 1 },
  'src/app/loadpaper.ts': { h1: 1 },
  // 605차: 견적서 — 탭의 「견적서」 묶음 안의 여섯 갈래, 인쇄하는 두 종이의 제목과 그 아래의 달라진 것 · 조건 · 더하는 줄 · 재료비에 들지 않은 것
  'src/app/quoteview.ts': { h4: 6 },
  'src/app/quotepaper.ts': { h1: 2, h4: 4 },
  // 599차: 재단 의뢰표의 칸 · 줄과 시트 · 적는 법 · 미리 보기 · 서식 옮기기
  'src/app/orderview.ts': { h4: 5 },
  // 600차: 업체 견본에서 읽은 칸(「재단 의뢰표」 묶음 안), 인쇄하는 도면 목록의 제목
  'src/app/ordersample.ts': { h4: 1 },
  'src/app/sheetlay.ts': { h1: 1 },
  // 601차: 작업장 화면(모달 제목)과 그 아래의 원판 · 부품 · 가구의 이름, 표시를 푼 부품
  // 603차 +1: 차례대로 붙이는 단계의 이름
  // 612차: 켜는 차례대로 넘기는 화면의 원판 이름 h3 +1
  // 619차 +2: 이름표에서 찾은 「이 한 장」과 그 아래의 「같은 부품 모두」
  'src/app/shopview.ts': { h2: 1, h3: 8, h4: 2 },
  // 619차: 이름표의 QR을 읽는 자리의 이름(작업장 화면 안), 인쇄하는 남은 것의 표의 제목과 그 아래의 부품표
  'src/app/scan.ts': { h3: 1 },
  'src/app/shoplist.ts': { h1: 1, h2: 1 },
  // 620차: 공정 시간과 납기 — 인쇄하는 쪽의 제목과 그 아래의 날마다, 탭의 묶음 안의 날마다의 시간 · 할 일 · 요일 · 날짜와 할 일의 공정마다
  'src/app/leadlist.ts': { h1: 1, h2: 2 },
  'src/app/leadview.ts': { h4: 4, h5: 1 },
  // 622차: 칠하기 — 인쇄하는 쪽의 제목과 도료 · 부품 · 그림, 탭의 묶음 안의 부품마다의 표
  'src/app/paintpaper.ts': { h1: 1, h2: 3 },
  'src/app/paintview.ts': { h4: 1 },
  // 623차: 문의 경첩과 쇼바 — 인쇄하는 쪽의 제목과 문마다
  'src/app/hingepaper.ts': { h1: 1, h2: 1 },
  // 624차: 라우터 프로그램 — 세팅 종이의 제목과 묶음, 프로그램마다
  'src/app/routepaper.ts': { h1: 1, h2: 1 },
  'src/app/routeview.ts': { h4: 1 },
  // 625차: 콘센트와 전선 구멍의 낼 구멍, 서랍과 레일의 살 레일 — 인쇄하는 쪽의 제목, 살 레일과 서랍마다
  'src/app/holeview.ts': { h4: 1 },
  'src/app/railpaper.ts': { h1: 1, h2: 2 },
  'src/app/railview.ts': { h4: 1 },
  // 626차: 가구마다 확인 — 인쇄하는 쪽의 제목, 넣고 본 값과 가구마다, 갈래마다. 탭에서는 먼저 볼 것과 편 가구의 갈래마다
  'src/app/surveypaper.ts': { h1: 1, h2: 2, h3: 1 },
  'src/app/surveyview.ts': { h4: 2 },
  // 627차: 나눈 상판 — 인쇄하는 쪽의 제목, 상판마다와 넣은 값, 이음 · 토막 · 원판. 탭에서는 상판마다 이음과 토막
  'src/app/toppaper.ts': { h1: 1, h2: 2, h3: 1 },
  'src/app/topview.ts': { h4: 1 },
  // 630차: 가전이 들어갈 자리 — 인쇄하는 쪽의 제목, 가전마다와 넣은 값. 탭에서는 편 가전의 살필 것과 보지 않은 것
  // 631차: 벽에 다는 장의 고정 — 인쇄하는 쪽의 제목, 벽마다의 그림과 장마다의 값, 설치도에 드는 표의 이름. 탭에서는 드는 고정과, 편 장의 살필 것 · 셈에 쓴 것 · 보지 않은 것
  'src/app/hangpaper.ts': { h1: 1, h2: 3 },
  'src/app/hangview.ts': { h4: 2 },
  // 632차: 가구 속의 조명 — 인쇄하는 쪽의 제목, 표마다의 이름과 그림마다의 이름. 탭에서는 넣는 물건의 갈래 넷과 표마다의 이름, 보지 않은 것
  'src/app/lightpaper.ts': { h1: 1, h2: 2 },
  'src/app/lightview.ts': { h4: 6 },
  // 633차: 위에서 놓는 인덕션과 개수대 — 인쇄하는 쪽의 제목과 기구마다의 이름, 설치도에 넣는 표의 이름. 탭에서는 사이와 여유, 기구마다의 이름, 내지 못한 것
  'src/app/droppaper.ts': { h1: 1, h2: 2 },
  'src/app/dropview.ts': { h4: 3 },
  // 634차: 이어진 장의 폭 나누기 — 인쇄하는 쪽의 제목과 표의 이름. 탭에서는 줄의 폭, 함께 쓰는 판의 구멍, 살필 것, 크기가 달라진 부품
  'src/app/rowpaper.ts': { h1: 1, h2: 1 },
  // 635차 +1: 줄의 높이와 깊이. 636차 +1: 옆 벽의 줄
  'src/app/rowview.ts': { h4: 6 },
  // 636차: 앞판의 줄과 틈 맞추기 — 틈, 맞추려다 어긋난 것, 일부러 다르게 한 줄, 깊이가 다른 이웃, 새 앞판, 함께 옮긴 구멍, 살필 것
  'src/app/frontview.ts': { h4: 7 },
  // 638차: 장 안의 선반 · 서랍 · 칸막이 — 칸마다, 칸막이, 옮기지 못하는 선반, 바꿀 것, 낮은 칸, 함께 바뀌는 것
  // 639차: 서랍의 줄마다, 더한 부품과 철물, 뺀 부품과 철물 +3
  // 640차: 문의 자리마다(바꿀 수 있는 것과 없는 것), 레일인지 묻는 말, 무늬 잇기, 메울 구멍, 몰라서 둔 구멍 +5
  'src/app/insideview.ts': { h4: 14 },
  // 637차: 짠 문의 홈과 장부 — 넣을 홈과 장부, 견줄 값, 짠 문, 가르지 못한 문, 잘못, 살필 것, 보지 않은 것, 홈과 장부를 넣은 문
  'src/app/doorview.ts': { h4: 8 },
  // 635차: SketchUp으로 되돌리기 — 묶음의 이름, 담지 못하는 것 · 달라진 것의 이름, 여는 법
  'src/app/backview.ts': { h4: 3 },
  'src/app/nichepaper.ts': { h1: 1, h2: 2 },
  'src/app/nicheview.ts': { h4: 1 },
  // 628차: 함께 고치는 것의 목록 — 「판 부품」 묶음과 고친 가구의 머리 안
  'src/app/platesview.ts': { h4: 1 },
  // 621차: 다시 만들기 — 작업장 화면의 한 장의 제목과 그 아래의 까닭 · 판 · 엣지 · 철물, 인쇄하는 쪽의 제목과 켜는 법 등
  'src/app/remakeview.ts': { h3: 1, h4: 4 },
  'src/app/remakepaper.ts': { h1: 1, h2: 1 },
  // 604차: 만들기 전 점검 — 찾은 것의 갈래마다(탭의 「만들기 전 점검」 묶음 안), 인쇄하는 쪽의 제목과 그 아래의 본 것 · 그림마다
  // 618차 +2: 처짐과 넘어짐에 쓸 값 안의 재질마다의 값 · 판마다 따로 넣는 무게
  'src/app/checkview.ts': { h1: 1, h2: 2, h4: 3 },
  // 613차: 철물 구멍의 틀 — 틀마다의 찾은 것(「철물 구멍의 틀」 묶음 안)
  'src/app/setsview.ts': { h4: 1 },
  // 614차: 크기를 바꾼 가구 — 달라진 부품의 표(「크기를 바꾼 가구」 묶음 안)
  // 615차 +1: 다보에 얹은 선반
  // 631차 +1: 나머지와 겹치거나 벌어진 것
  'src/app/resizeview.ts': { h4: 3 },
  // 615차: 마감 바꿔 보기 — 무엇을 무엇으로 · 갈래 · 처음과 견주기 · 값을 넣지 않은 재료 · 새로 드는 원판의 결, 제안서의 칸들(묶음 안), 고객의 종이(표지의 제목 · 부분 다섯 · 안의 이름)
  'src/app/finishview.ts': { h4: 5 },
  'src/app/proposalview.ts': { h4: 6 },
  'src/app/proposalpaper.ts': { h1: 1, h2: 5, h3: 1 },
  // 616차: 현장 벽에 맞추기 — 필러와 놓는 법 · 셈한 답 · 답의 갈래마다 · 닿는 문 · 뚫지 못한 구멍(묶음 안), 종이의 제목과 표마다의 제목
  // 618차 +1: 기둥만큼 따내지 못한 판
  // 629차 +1: 맞추는 벽의 목록 — 「현장 벽에 맞추기」 묶음(h3) 안
  'src/app/fitview.ts': { h1: 1, h4: 14 },
  // 617차 우리 장으로 벽 채우기: 벽 · 줄(도우미) · 필러와 상판 · 나눈 법. 묶음의 이름(h3) 아래 단계
  // 618차 +1: ㄱ자로 만나는 옆 벽
  'src/app/runview.ts': { h4: 5 },
  // 603차: 조립 설명서 — 탭의 단계마다(「조립 설명서」 묶음 안), 인쇄하는 쪽의 제목과 그 아래의 철물 · 단계
  'src/app/stepview.ts': { h1: 1, h2: 2, h4: 1 },
  // 유입 ④-1: 파일 주소 창(다른 사이트 확인·「주소로 열기」 — 바로 가기 안내 꼴 모달 제목)
  'src/app/openurl.ts': { h2: 1 },
  'src/app/panel.ts': { h3: 2 },
  'src/app/shortcuts.ts': { h2: 1, h3: 1 },
  // 572차: 앞 판과 견준 부품의 인쇄 쪽(화면에는 없고 인쇄할 때만 — 쪽의 하나뿐인 머리글)
  'src/app/versusview.ts': { h1: 1 },
};
/** 머리 꼴 class를 만드는 줄: 그 줄이 머리글을 만들거나(품음) KEEP 까닭 */
const HEAD_CLASSES: Record<string, string> = {
  phead: 'KEEP 패널 탭 줄·닫기(탭 목록이 이름 — NC 패널 탭 줄과 같은 꼴)',
  titlebar: 'KEEP 제목 막대(문서 이름·도구 — 머리글은 처음 화면 h1)',
  brand: 'KEEP 처음 화면 링크(누르는 칸 안 머리글 금지)',
  'brand-text': 'KEEP 링크 글',
  'brand-sub': 'KEEP 링크 글',
  'busy-title': 'KEEP 여는 중 진행 글(aria-live — 단계·파일 이름이 바뀌는 값 글)',
  'recent-head': '품음 h2',
  'ml-head': '품음 role=heading',
  'ex-head': '품음 role=heading',
  'sc-head': '품음 h2',
  'nest-head': '품음 h4',
  'shop-head': '품음 h3',
};

// ───────────────────────── (나) 셈 ─────────────────────────

const one = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const HEADING = 'h1, h2, h3, h4, h5, h6, [role=heading]';
/** 머리 꼴 칸(눈에 머리로 보이는 꼴의 후보) */
const HEADLIKE = '[class*=head], [class*=title], [class*=caption], [class*=legend], [class*=brand], b, strong, legend, caption';
/** 누르는 칸(안에 머리글을 두면 그 이름 속 머리글) */
const CLICKABLE =
  'button, a[href], summary, label, [role=button], [role=link], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=treeitem], [role=checkbox], [role=switch]';
/** 머리글이 아닌 것이 맞는 머리 꼴 칸(고르개 — 까닭) */
const KEEP: [string, string][] = [
  ['.phead', '패널 탭 줄·닫기'],
  ['.titlebar', '제목 막대'],
  ['.busy-title', '여는 중 진행 값 글(aria-live)'],
  // 502차: 판단 거리를 풂 — WCAG 기법 H42 시험 2 「heading markup is not used when content is not a heading」(이 줄은 한 알림 글의 첫 부분이지 절 머리가 아님)
  ['.notice-text > b', '알림(alert·status) 요지 첫 줄 — 알림 낭독의 일부(502차 풂 — H42 시험 2)'],
  ['.facts b', '처음 화면 사실 줄 안 머리말(지원 형식 — NC와 같은 판단 거리)'],
  ['.mb-value', '측정·고른 것·카메라 띠 값 글'],
  ['.pfoot b', '패널 아래 띠(aria-live) 값 줄 머리말·측정 값'],
  ['.ex-group > legend', '라디오 묶음 이름(fieldset legend — 이미 묶음 이름)'],
];

/** 접근성 트리에 보이는가: hidden·inert·aria-hidden 조상, 줄 안 display 없음, 닫힌 details의 몸(머리 summary 밖) — names316 꼴 */
function shown(el: Element): boolean {
  if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  for (let e: Element | null = el; e; e = e.parentElement) {
    if ((e as HTMLElement).style?.display === 'none') return false;
    const d: HTMLElement | null = e.parentElement;
    if (d?.localName === 'details' && !d.hasAttribute('open') && !(e.localName === 'summary' && e === d.querySelector(':scope > summary'))) return false;
  }
  return true;
}
const levelOf = (el: Element): number => (el.getAttribute('role') === 'heading' ? Number(el.getAttribute('aria-level') ?? 2) : Number(el.localName[1]));
const markup = (el: Element): string => `${el.localName}${el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : ''}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`;

interface Head {
  level: number;
  text: string;
  where: 'panel' | 'dialog' | 'app';
  el: Element;
}
interface Audit {
  heads: Head[];
  /** 어긴 것(②~④): 「갈래 상태: 글 — 마크업」 */
  bad: string[];
  /** 머리 꼴 칸 판정(품음·KEEP 까닭) */
  cells: string[];
  /** 보이는 패널 절(section.psec) 수 */
  panelSecs: number;
  /** ⑤ 보이는 대화 상자의 이름과 제목 머리글(셈 때 — 닫은 뒤에는 id를 찾을 수 없다), 없으면 null */
  dialog: string | null;
}

/** 한 상태의 셈: 셈할 뿌리들(앱 뿌리·대화 상자) 안에서, 코어 3D 보기 안은 뺀다 */
function audit(state: string, roots: Element[]): Audit {
  const inScope = (el: Element): boolean => !el.closest('.view-host') && shown(el);
  const all = (sel: string): Element[] => [...new Set(roots.flatMap((r) => [...(r.matches(sel) ? [r] : []), ...r.querySelectorAll(sel)]))].filter(inScope);
  // 498차: 패널은 aside가 아니라 이름 있는 section(region — APG complementary 최상위, landmarks338)
  const heads: Head[] = all(HEADING).map((el) => ({ level: levelOf(el), text: one(el.textContent), where: el.closest('section.panel') ? 'panel' : el.closest('[role=dialog]') ? 'dialog' : 'app', el }));
  const bad: string[] = [];
  const cells: string[] = [];
  // ② 머리 꼴 칸: 머리글이거나 머리글을 품거나 머리글 안이면 됨, 아니면 KEEP 까닭 — 머리 꼴 칸 안의 머리 꼴 칸은 바깥이 맡는다
  const like = all(HEADLIKE);
  for (const el of like) {
    if (like.some((o) => o !== el && o.contains(el))) continue;
    const text = one(el.textContent);
    if (!text) continue;
    if (el.matches(HEADING) || el.querySelector(HEADING) || el.closest(HEADING)) {
      cells.push(`${markup(el)} 머리글`);
      continue;
    }
    const keep = KEEP.find(([sel]) => el.matches(sel));
    if (keep) cells.push(`${markup(el)} KEEP ${keep[1]}`);
    else bad.push(`② ${state}: 「${text.slice(0, 40)}」 — ${markup(el)}(보이는 머리 꼴인데 머리글 아님)`);
  }
  // ③ 누르는 칸 안 머리글·글자 없는 값 글 머리글, ④ 빈 머리글·단계 없는 role=heading·잇단 같은 단계 같은 글
  heads.forEach((h, i) => {
    const m = markup(h.el);
    if (h.el.closest(CLICKABLE)) bad.push(`③ ${state}: 「${h.text}」 — ${m}(누르는 칸 ${markup(h.el.closest(CLICKABLE)!)} 안)`);
    if (h.text && !/\p{L}/u.test(h.text)) bad.push(`③ ${state}: 「${h.text}」 — ${m}(글자 없는 값 글)`);
    if (!h.text) bad.push(`④ ${state}: 빈 머리글 — ${m}`);
    if (h.el.getAttribute('role') === 'heading' && !/^[1-6]$/.test(h.el.getAttribute('aria-level') ?? '')) bad.push(`④ ${state}: 「${h.text}」 — ${m}(aria-level 없음)`);
    const p = heads[i - 1];
    if (p && p.level === h.level && p.text === h.text && h.text) bad.push(`④ ${state}: h${h.level} 「${h.text}」 잇달아 둘`);
  });
  const box = all('[role=dialog]')[0];
  const title = box && heads.find((x) => box.contains(x.el));
  const by = box?.getAttribute('aria-labelledby');
  const label = box?.getAttribute('aria-label');
  const dialog = !box
    ? null
    : !title
      ? '제목 머리글 없음'
      : by
        ? `aria-labelledby → h${title.level} 「${one(document.getElementById(by)?.textContent)}」${document.getElementById(by) === title.el ? '' : ' — 다른 칸'}`
        : `aria-label 「${label}」 = 제목 머리글 ${title.level}단계 글${label === title.text ? '' : ' — 다름'}`;
  return { heads, bad, cells, panelSecs: all('section.panel section.psec').length, dialog };
}

// ───────────────────────── 넓은 손가락 화면(names316 꼴 — 측정·고른 것 띠가 보이는 꼴) ─────────────────────────

const XL = { w: 1920, h: 1080 };
function feature(f: string): boolean {
  const q = f.trim().match(/^\(\s*([\w-]+)\s*:\s*([^)]*?)\s*\)$/);
  if (!q) return ['screen', 'all'].includes(f.trim());
  const [, k, v] = q as unknown as [string, string, string];
  if (k === 'pointer') return v === 'coarse';
  if (k === 'max-width') return XL.w <= parseFloat(v);
  if (k === 'min-width') return XL.w >= parseFloat(v);
  if (k === 'max-height') return XL.h <= parseFloat(v);
  if (k === 'min-height') return XL.h >= parseFloat(v);
  return false;
}
const mediaMatch = (q: string): boolean => q.split(',').some((part) => part.split(/\s+and\s+/).every((f) => feature(f)));

// ───────────────────────── 가짜 그림 틀·기다림 ─────────────────────────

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
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  measureLog: unknown[];
  menu: HTMLElement | null;
  exportDialog: { isOpen: boolean; close(): void } | null;
  shortcutsClose: (() => void) | null;
  panel: { el: HTMLElement; logOpen: boolean; show(d: SkpDoc | null): void; rerender(): void; refreshSelection(): void };
  recentList: HTMLElement;
  recentCard: HTMLElement;
  els: { viewBtn: HTMLButtonElement; measureLogBtn: HTMLButtonElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  refreshChrome(): void;
  refreshStatus(): void;
  renderSceneTabs(): void;
  recentRow(e: RecentEntry, now: number): HTMLElement;
  select(sel: { kind: 'node'; index: number } | null): void;
  setPanelOpen(on: boolean): void;
  setMeasureMode(m: 'tape' | 'protractor' | null): void;
  toggleViewMenu(btn: HTMLButtonElement): void;
  toggleMoreMenu(): void;
  toggleSectionMenu(): void;
  toggleThemeMenu(): void;
  closeMenu(): void;
  openShortcuts(): void;
  savePng(): void;
  loadFailed(name: string, retry: () => unknown, error: unknown): void;
  closeNotice(): void;
  setBusy(name: string | null, fraction?: number, stage?: string): void;
}

const DOC_NAME = 'house.skp';
const BYTES = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(DOC_NAME, BYTES.length, { scene: skpToScene(BYTES, { name: DOC_NAME, outline: true, extras: true }), ms: 12 });
const chunkError = (name: string): TypeError => new TypeError(`Failed to fetch dynamically imported module: http://x/assets/${name}-x.js`);

/**
 * 상태마다 닿는 머리글 가운데 패널 밖(처음 화면·측정 띠·대화 상자)의 표 — 「hN 글」. 패널 안 머리글은 절(section.psec)마다 첫 자식 h3 하나로 따로 센다(글은 예제 파일 수에 따름).
 * 모형 화면(패널 밖)에 머리글이 없는 것은 사용자 결정 거리(h1·h2 없이 패널 절 h3로 시작 — names316 (다)).
 */
const HEADS: Record<string, string[]> = {
  '처음 화면·최근 문서': ['h1 SketchUp 파일을 브라우저에서 3D로 보기', 'h2 최근 문서'],
  '모형 열림·패널 닫힘': [],
  '태그·재질 탭': [],
  '구성 탭': [],
  '선택 탭·고른 것': [],
  '선택 탭·속성 사전': [],
  '정보 탭': [],
  '측정 기록 펼침': ['h3 최근 측정 2개'],
  '표준 뷰 메뉴': [],
  '보기 설정 메뉴': [],
  '단면 메뉴': [],
  '앱 설정 메뉴': [],
  '단축키 창': ['h2 키보드 바로 가기', 'h3 보기', 'h3 파일·도구', 'h3 3D 보기 키보드 고르기', 'h3 목록·메뉴·패널', 'h3 걷기(1인칭)'],
  '그림 저장 창': ['h2 그림 저장'],
  '알림(받기 실패)': [],
  '여는 중': [],
};
/** 패널 머리글이 있어야 하는 상태(패널을 연 상태) */
const PANEL_OPEN = new Set(['태그·재질 탭', '구성 탭', '선택 탭·고른 것', '선택 탭·속성 사전', '정보 탭', '측정 기록 펼침', '그림 저장 창']);
/** ⑤ 대화 상자 이름과 그 제목 머리글(표에만 — 가리켜도 좋고 같은 글이어도 좋음) */
const DIALOGS: Record<string, string> = {
  '단축키 창': 'aria-labelledby → h2 「키보드 바로 가기」',
  '그림 저장 창': 'aria-label 「그림 저장」 = 제목 머리글 2단계 글',
};

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const timerSpies: MockInstance[] = [];
let a: Inner;
const AUDITS = new Map<string, Audit>();
const MISS: string[] = [];
/** 알림 상태에서 앱이 남긴 받기 실패 console.error 수(그 오류 길을 일부러 부른 것 — 받아 센다) */
let noticeErrors = -1;

function take(state: string): void {
  frame();
  const roots = [document.getElementById('app')!, ...document.querySelectorAll('body > .sc-backdrop [role=dialog]')];
  AUDITS.set(state, audit(state, roots));
}

/** 상태 열여섯을 차례로 만든다 */
async function pass(): Promise<void> {
  const d = a.doc!;
  // 1. 처음 화면 + 최근 문서 한 줄
  a.doc = null;
  a.refreshChrome();
  a.renderSceneTabs();
  const now = Date.now();
  a.recentList.replaceChildren(a.recentRow({ id: `${DOC_NAME}:100`, name: DOC_NAME, size: 100, time: now }, now));
  a.recentCard.hidden = false;
  await settle();
  take('처음 화면·최근 문서');
  a.recentList.replaceChildren();
  a.recentCard.hidden = true;
  a.doc = d;
  a.refreshChrome();
  a.renderSceneTabs();
  // 2. 모형 열림·패널 닫힘
  a.setPanelOpen(false);
  await settle();
  take('모형 열림·패널 닫힘');
  a.setPanelOpen(true);
  // 3~7. 패널 탭 넷과 속성 사전
  for (const [tab, state] of [
    ['tags', '태그·재질 탭'],
    ['outline', '구성 탭'],
  ] as const) {
    d.panelTab = tab;
    a.panel.show(d);
    await settle();
    take(state);
  }
  d.panelTab = 'entity';
  a.panel.show(d);
  a.select({ kind: 'node', index: 0 });
  await settle();
  take('선택 탭·고른 것');
  const body = a.panel.el.querySelector<HTMLElement>('[role=tabpanel]')!;
  const attrs = { Render: { mode: 'fast', size: '2' } };
  body.append(attrSection({ scene: { meta: { attributes: [attrs] } } } as unknown as SkpDoc, { title: '', rows: [], dicts: attributeDicts(attrs, 'definition'), moreDicts: [] }));
  await settle();
  take('선택 탭·속성 사전');
  a.select(null);
  d.panelTab = 'info';
  a.panel.show(d);
  await until(() => !!a.panel.el.querySelector('.scene-card'), '정보 탭 장면 카드');
  await settle();
  take('정보 탭');
  // 8. 측정 기록 펼침(측정 띠 기록 — 패널 아래 띠 기록도 펼침)
  d.panelTab = 'tags';
  a.panel.show(d);
  a.setMeasureMode('tape');
  a.measureLog = [tapeResult([0, 0, 0], [1000, 0, 0]), tapeResult([0, 0, 0], [0, 250, 0])];
  a.panel.logOpen = true;
  a.refreshStatus();
  a.panel.refreshSelection();
  await settle();
  a.els.measureLogBtn.click();
  await settle();
  if (a.els.measureLogBtn.getAttribute('aria-expanded') !== 'true') MISS.push('측정 띠 기록 펼침');
  take('측정 기록 펼침');
  a.els.measureLogBtn.click();
  a.setMeasureMode(null);
  a.measureLog = [];
  a.panel.logOpen = false;
  a.refreshStatus();
  a.panel.refreshSelection();
  await settle();
  // 9~12. 메뉴 넷
  for (const [state, open] of [
    ['표준 뷰 메뉴', () => a.toggleViewMenu(a.els.viewBtn)],
    ['보기 설정 메뉴', () => a.toggleMoreMenu()],
    ['단면 메뉴', () => a.toggleSectionMenu()],
    ['앱 설정 메뉴', () => a.toggleThemeMenu()],
  ] as const) {
    open();
    await settle();
    if (!a.menu) MISS.push(state);
    take(state);
    a.closeMenu();
    await settle();
  }
  // 13. 단축키 창(모달 — 뒤는 inert)
  a.openShortcuts();
  await until(() => !!document.querySelector('.sc-box'), '단축키 창');
  await settle();
  take('단축키 창');
  a.shortcutsClose?.();
  await settle();
  // 14. 그림 저장 창(비모달)
  a.savePng();
  await until(() => !!a.exportDialog?.isOpen, '그림 저장 창');
  await settle();
  take('그림 저장 창');
  a.exportDialog!.close();
  await settle();
  // 15. 알림(받기 실패 — 앱은 까닭 글을 console.error로: 이 오류 길을 일부러 부르므로 받아 센다)
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  a.loadFailed('키보드 바로 가기', () => undefined, chunkError('shortcuts'));
  noticeErrors = err.mock.calls.length;
  err.mockRestore();
  await settle();
  take('알림(받기 실패)');
  a.closeNotice();
  // 16. 여는 중 덮개
  a.setBusy(DOC_NAME, 0.4, '읽기');
  await settle();
  take('여는 중');
  a.setBusy(null);
  await settle();
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 앱 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) timerSpies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — names316과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/exporter'), import('../../src/app/shortcuts'), import('../../src/app/picklist')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: mediaMatch(media),
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }));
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
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await a.setDoc(sampleDoc());
  frame();
  await settle();
  await pass();
}, 60_000);

afterAll(() => {
  a?.shortcutsClose?.();
  a?.exportDialog?.close();
  a?.closeMenu();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  frames.clear();
  for (const s of timerSpies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

describe('346차 (가) 머리글 정적 표', () => {
  it('src에서 머리글을 만드는 자리(h(\'hN\'·role: \'heading\')가 표 그대로 — 새 머리글은 단계와 함께 이 표에', () => {
    const src = resolve(__dirname, '../../src');
    const got: Record<string, Record<string, number>> = {};
    for (const f of readdirSync(src, { recursive: true }) as string[]) {
      if (!f.endsWith('.ts')) continue;
      const text = readFileSync(join(src, f), 'utf8');
      const n: Record<string, number> = {};
      for (const m of text.matchAll(/\bh\('(h[1-6])'|role: 'heading'/g)) n[m[1] ?? 'heading'] = (n[m[1] ?? 'heading'] ?? 0) + 1;
      if (Object.keys(n).length) got[`src/${f.split(sep).join('/')}`] = n;
    }
    expect(got).toEqual(MAKES);
  });

  it('머리 꼴 class를 만드는 줄은 머리글을 품거나(그 줄이 h2·role=heading을 만듦) KEEP 까닭이 있다', () => {
    const src = resolve(__dirname, '../../src');
    const seen: Record<string, string> = {};
    const bad: string[] = [];
    for (const f of readdirSync(src, { recursive: true }) as string[]) {
      if (!f.endsWith('.ts')) continue;
      for (const line of readFileSync(join(src, f), 'utf8').split('\n'))
        for (const m of line.matchAll(/class: '([a-z-]*(?:head|title|caption|legend|brand)[a-z-]*)'/g)) {
          const why = HEAD_CLASSES[m[1]!];
          seen[m[1]!] = why ?? '표 밖';
          if (why?.startsWith('품음') && !/\bh\('h[1-6]'|role: 'heading'/.test(line)) bad.push(`${f} ${m[1]}: 머리글을 품지 않음`);
        }
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(seen).toEqual(HEAD_CLASSES);
  });
});

describe('346차 (나) 실제 앱 — 상태 열여섯', () => {
  it('시험 틀: 상태를 모두 만들었고(메뉴·기록이 열림), 알림의 받기 실패 console.error는 한 번(받아 셈), 잡히지 않은 예외가 없다', () => {
    expect([...AUDITS.keys()]).toEqual(Object.keys(HEADS));
    expect(MISS).toEqual([]);
    expect(noticeErrors).toBe(1);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('① 패널 밖 머리글 표(처음 화면·측정 띠·대화 상자)와 패널 머리글(절마다 첫 자식 h3 하나)', () => {
    const got: Record<string, string[]> = {};
    const bad: string[] = [];
    for (const [state, r] of AUDITS) {
      got[state] = r.heads.filter((x) => x.where !== 'panel').map((x) => `h${x.level} ${x.text}`);
      const panel = r.heads.filter((x) => x.where === 'panel');
      for (const p of panel) if (!(p.el.localName === 'h3' && p.el.parentElement?.matches('section.psec') && p.el.parentElement.firstElementChild === p.el)) bad.push(`${state}: 패널 머리글 「${p.text}」 ${markup(p.el)}이 절 첫 자식 h3가 아님`);
      if (PANEL_OPEN.has(state) && panel.length === 0) bad.push(`${state}: 패널 머리글 없음`);
      if (panel.length !== r.panelSecs) bad.push(`${state}: 패널 절 ${r.panelSecs} · 머리글 ${panel.length}(절마다 하나여야)`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(got).toEqual(HEADS);
  });

  it('②③④ 보이는 머리 꼴 칸은 머리글이거나 머리글을 품고(아니면 KEEP 까닭), 누르는 칸 안·값 글·빈·잇단 같은 글 머리글이 없다', () => {
    const bad = [...AUDITS.values()].flatMap((r) => r.bad);
    const cells = [...new Set([...AUDITS.values()].flatMap((r) => r.cells))].sort();
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}\n머리 꼴 칸 판정:\n${cells.join('\n')}`).toEqual([]);
    // 고친 두 칸이 머리글을 품은 칸으로 셈에 든다(머리 꼴 칸 판정)
    expect(cells.filter((c) => /^div\.(?:ex|ml)-head /.test(c))).toEqual(['div.ex-head 머리글', 'div.ml-head 머리글']);
  });

  it('⑤ 대화 상자 이름과 제목 머리글(표)', () => {
    const got: Record<string, string> = {};
    for (const [state, r] of AUDITS) if (r.dialog !== null) got[state] = r.dialog;
    expect(got).toEqual(DIALOGS);
  });

  it('셈이 어김을 잡는다(꾸민 꼴 여덟은 잡고, 숨긴 칸·머리글을 품은 칸은 잡지 않음)', () => {
    const forms: [string, string, RegExp | null][] = [
      ['머리 꼴 class 그냥 글', '<div class="x-head">묶음 이름</div>', /^② /],
      ['굵은 글로만 낸 묶음 이름', '<p><b>굵은 묶음</b></p>', /^② /],
      ['단추 안 머리글', '<button><h3>누름</h3></button>', /^③ .*누르는 칸/],
      ['요약 안 역할 머리글', '<details open><summary><span role="heading" aria-level="3">요약</span></summary></details>', /^③ .*누르는 칸/],
      ['수만 든 머리글', '<h3>1,234</h3>', /^③ .*값 글/],
      ['빈 머리글', '<h3> </h3>', /^④ .*빈 머리글/],
      ['잇단 같은 글', '<h3>같음</h3><h3>같음</h3>', /^④ .*잇달아/],
      ['단계 없는 역할 머리글', '<div role="heading">단계 없음</div>', /^④ .*aria-level 없음/],
      ['숨긴 칸', '<div hidden><div class="y-title">숨김</div><h3></h3></div>', null],
      ['머리글을 품은 칸', '<div class="z-head"><h2>품음</h2><button>닫기</button></div>', null],
    ];
    const got: string[] = [];
    for (const [what, html, want] of forms) {
      const box = document.body.appendChild(document.createElement('div'));
      box.innerHTML = html;
      const r = audit(what, [box]);
      box.remove();
      if (want ? !(r.bad.length >= 1 && r.bad.every((b) => want.test(b))) : r.bad.length) got.push(`${what}: ${JSON.stringify(r.bad)}`);
    }
    expect(got).toEqual([]);
  });
});
