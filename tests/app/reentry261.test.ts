// @vitest-environment jsdom
/**
 * 261차: 연타·재진입 견딤 감사(NC 244·STEP 259차와 같은 주제 — 257차 늦은 콜백·256차 워커 오류의 짝, 기능 쪽 견딤).
 * 기준: 오래 걸리는(await가 있는) 일을 시작하는 버튼·끌어다 놓기를 빠르게 두 번 누르거나 그 일이 끝나기 전에 같은 일·다른 일을 또 시작해도
 * (가) 잡히지 않은 예외·약속 거부가 없고, (나) 같은 일을 두 번 하지 않거나(막음 — 버튼 disabled·바쁨 깃발·차례 번호) 둘째가 첫째를 바르게 대신하며
 *     결과가 둘 다 남거나 섞이지 않고(최근 문서 줄 두 벌·내려받기 둘·공유 둘·옛 그림에 새 문서 이름), (다) 여는 중 덮개·막은 버튼·멈춘 다시 손질·되찾음 안내가 남지 않으며,
 *     (라) 초점이 갈 곳이 있다.
 * (ㄱ) 소스 글: `void this.<일>(` 자리를 파일마다 표(.runtime/r261/progress.md)와 견주고(표 밖에 새 자리가 생기면 실패), 고친 줄 셋의 꼴을 본다.
 * (ㄴ) 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 그리기 문맥만 가짜 WebGL2, 해석 워커는 같은 스레드 — exportfail259 꼴)에서 두 번 누르거나 겹쳐 시작한다.
 *     끝나는 때는 붙잡아 둔 약속(코어 toBlob·최근 문서 목록)으로 정한다. 경우마다 가짜를 원래대로 돌린다.
 * (ㄷ) 문맥 잃음·되찾음(release.ts ContextWatch — 가짜 뷰어·가짜 손질 워커): 손질 결과를 주는 사이 또 잃었다 되찾는다(휴대폰은 앱을 뒤로 보낼 때마다 잃는다).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ContextRestoreNeed } from 'opencad-viewer3d';
import type { Scene3d } from 'opencad-viewer3d/types';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { ContextWatch, RESTORE_FAIL_TITLE, type ContextUi, type WatchViewer } from '../../src/app/release';
import { RecentStore, recentId, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import type { HeldTexture, RecolorResult } from '../../src/app/protocol';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

// ───────────────────────── (ㄱ) 소스 글 ─────────────────────────

const SRC = resolve(__dirname, '../../src');
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');
/** 기다리지 않고 오래 걸리는 일을 부르는 자리(리드 셈 grep과 같은 꼴) */
const VOID_CALL = /void this\.[a-zA-Z]+\(/;
/** progress.md 표 A의 자리: 파일마다 코드 줄 수(주석 줄 빼고) */
const VOIDS: Record<string, number> = {
  // 예제 열기 둘·파일 고르기·끌어다 놓기·최근 목록 그리기 셋·최근 문서 열기·최근 문서 남기기·측정 도구 만들기,
  // 317차 +2: 최근 문서 지우기 둘(✕·「모두 지우기」 — dropRecent; 옛 `void this.recent.remove(`·`clear(`는 이 꼴에 걸리지 않았다. 두 번 누름은 아래 실제 앱 시험)
  // 375차 +1: 탭이 다시 보일 때 처음 화면 최근 목록 다시 그리기(refreshRecent — 겹쳐 불러도 마지막 목록으로 그림, reentry 아래 실제 앱 시험·recenttime375)
  // 유입 ④-1 +1: 「주소로 열기」 창에서 고른 주소 받기(openUrl — 창은 한 번에 하나, 새 열기는 openSeq로 앞 열기를 밀어냄 — 주소로 연 파일·끌어 놓기와 같은 길)
  // 485차 +1: 주소로 연 파일 최근 문서 남기기(openUrl — keepRecent, 파일 열기와 같은 자리 꼴: add 결과를 기다린 뒤에만 다시 그림·실패는 삼킴)
  'app/app.ts': 15,
  // 안내 모두 고르기(메뉴 — 동기, 돌려받은 참거짓만 버림)
  'app/measure.ts': 1,
  // 563차 판 부품 다시 찾기 셋(원 바꾸기·다시 찾기 단추·범위 — start가 앞 워커를 먼저 끝내고, 늦은 결과는 그 워커의 것인지 보고 버림)
  // 574차 +1: 판 부품 DXF 저장(엣지로 고른 변을 더해 적는 동안 다시 누르면 버리고, 그사이 목록이 바뀌면 그만둠)
  // 589차 +2: 조립 그림을 펴고 접기(단추·받지 못했을 때의 다시 시도 — 조각은 한 번만 받고, 받는 사이 문서가 바뀌면 그만둠)
  // 590차 +2: 치수 도면을 펴고 접기(〃). 치수 도면 DXF 저장 +1(나눠 적는 동안 다시 눌러도 저마다 한 파일이고, 그사이 다시 그리면 그만둠)
  // 591차 +2: 작업 묶음을 펴고 접기(〃). 묶음 만들기 +1(만드는 동안 다시 누르면 취소)
  // 592차 +3: 가구 나누기를 펴고 접기(〃) 둘과 그 조각을 받지 못했을 때 작업 묶음 다시 펴기. 묶음의 안을 나누기 +1(나누는 동안은 단추를 끄고 busy로 거절, 목록이 바뀌면 버림)
  // 594차 +5: 가구를 미리 나눠 두기 셋(배치 · 이름표를 펼 때, 조각을 다시 받을 때 — soon이 있으면 겹쳐 하지 않는다)과 번호 적기 셋(뽑은 뒤와 앞 판의 번호 이어 쓰기 — 그사이 목록이 바뀌면 버리고, 거듭 적어도 같은 값이다)
  // 595차 +1: 고른 부품의 이름표를 펼 때 가구를 미리 나눠 두기(〃)
  // 596차 +2: 철물 목록을 펴고 접기(〃 — 조각은 한 번만 받고, 받는 사이 문서가 바뀌면 그만둠)
  // 597차 +3: 철물에서 고른 것으로 목록을 다시 빼기(목록 · 다시 넣기 단추 · 조각을 다시 받을 때 — 고른 차례로 적고, 앞의 것은 버린다)
  // 598차 +2: 재료비 셈을 펴고 접기(〃)
  // 599차 +3: 재단 의뢰표를 펴고 접기(〃 — 조각을 받지 못했을 때 다시 하는 것까지)
  // 601차 +3: 작업장 화면 열기 둘(단추 · 조각을 받지 못했을 때)과, 표시한 적이 있는 파일이면 그 조각을 미리 받기(〃 — 열려 있으면 다시 열지 않는다)
  // 603차 +3: 조립 설명서를 펴고 접기(〃 — 조각을 받지 못했을 때 다시 하는 것까지)와, 작업장에서 그 조각을 받지 못했을 때 작업장 다시 열기
  // 604차 +3: 만들기 전 점검을 펴고 접기(〃 — 조각을 받지 못했을 때 다시 하는 것까지)
  // 605차 +3: 견적서를 펴고 접기(〃)
  // 606차 +2: 포장과 출고를 펴고 접기(〃)
  // 608차 +1: 설치도를 펴고 접기 +2(〃), 만들기 전 점검의 조각 받기를 따로 떼어 -1
  // 609차 +3: 여러 현장 함께 재단을 펴고 접기(〃 — 조각을 받지 못했을 때 다시 하는 것까지)와, 이 파일의 부품을 모을 때 가구 나누기의 조각을 받지 못했을 때
  // 610차 +4: 가진 재료와 발주를 펴고 접기(〃 — 조각을 받지 못했을 때 다시 하는 것까지)와, 장부를 쓰고 있을 때 묻는 줄을 위해 조각을 미리 받기(한 번만), 모을 때 철물 목록의 조각을 받지 못했을 때
  // 611차 +2: 무늬 잇기의 조각 받기(받은 다음 그 문서면 한 번 그린다)와, 모을 때 그 조각을 받지 못했을 때
  // 613차 +3: 철물 구멍의 틀을 펴고 접기(〃)와, 틀을 기억해 두었을 때 목록과 함께 미리 받기(받은 것이 있으면 하지 않는다)
  // 614차 +4: 크기를 바꾼 가구를 펴고 접기(〃), 받지 못했을 때 다시, 지은 가구로 보기(열린 것을 바꿔 끼운다), 모음의 조각을 다시
  // 615차 +2: 마감 바꿔 보기를 펴고 접기(〃 — 받지 못했을 때 다시 하는 것까지), 그 안으로 보기(열린 것을 바꿔 끼운다). 견적서는 조각 받기를 나눠 다시 하는 자리가 하나 줄었다
  // 616차 +4: 현장 벽에 맞추기를 펴고 접기(〃 — 받지 못했을 때 다시 하는 것까지), 맞춘 가구로 보기(열린 것을 바꿔 끼운다), 작업장이나 모음에서 고친 묶음을 다시 읽기(조각이 있거나 묶은 것이 있을 때만)
  // 617차 +3: 우리 장으로 벽 채우기를 펴고 접기(〃 — 받지 못했을 때 다시 하는 것까지), 지은 부엌으로 보기(열린 것을 바꿔 끼운다)
  // 618차 +1: 처지는 선반의 「가구의 폭 바꿔 보기」(크기를 바꾼 가구를 펴고 새 폭을 넣는다. 거듭 눌러도 같은 폭)
  // 620차 +2: 공정 시간과 납기를 펴고 접기(〃 — 받지 못했을 때 다시 하는 것까지)
  // 622차 +2: 칠하기를 펴고 접기(〃 — 받지 못했을 때 다시 하는 것까지)
  // 623차 +5: 문의 경첩과 쇼바를 펴고 접기와 그 문의 구멍의 틀 열기(〃), 모음에 담을 때 칠할 넓이(〃)
  // 625차 +5: 콘센트와 전선 구멍, 서랍과 레일을 펴고 접기(〃 — 받지 못했을 때 다시 하는 것까지)와 구멍을 낸 가구로 보기(열린 것을 바꿔 끼운다)
  // 626차 +3: 가구마다 확인을 펴고 접기(〃 — 받지 못했을 때 다시 하는 것까지)와 누른 줄로 가기(편 화면이면 그 자리로만)
  // 627차 +3: 상판을 나누고 잇기를 펴고 접기(〃)와 나눈 가구 열기
  // 630차 +3: 가전이 들어갈 자리를 펴고 접기(〃)와 크기를 바꾼 가구를 적은 다음 차례로 다시 짓기(바쁘면 돌아간다)
  // 631차 +2: 벽에 다는 장의 고정을 펴고 접기(〃)
  // 632차 +2: 가구 속의 조명을 펴고 접기(〃)
  // 633차 +2: 위에서 놓는 인덕션과 개수대를 펴고 접기(〃)
  // 634차 +2: 이어진 장의 폭 나누기를 펴고 접기(〃)
  // 635차 +3: SketchUp으로 되돌리기를 펴고 접기(단추와 조각을 받지 못했을 때의 다시)
  'app/platesview.ts': 111,
  // 617차 우리 장으로 벽 채우기: 다시 재기 다섯(차례가 지난 것은 버린다) · 보관하기와 짓기 둘(하는 동안 단추를 끄고, 바쁘면 돌아간다) · 장 빼기 · 보관함 파일 읽기(끝난 때의 보관함에 더한다)
  'app/runview.ts': 9,
  // 602차: 원재 셈하기(기억한 것을 되살릴 때까지 기다린다. 거듭 눌러도 같은 답이고, 목록이 바뀌면 버린다)
  'app/barview.ts': 1,
  // 601차: 작업장 화면을 여는 단추 둘(가구를 나눌 때까지 기다리고, 열려 있으면 그만둔다), 화면 켜 두기 둘(닫았으면 받은 것을 놓는다)과 놓기 셋, 원판에 앉히기(앉히는 중이면 버린다), 표시 파일 읽기(목록이 바뀌면 버린다)
  // 602차 +2: 나머지 다시 앉히기와 빈 자리에 앉히기(앉히는 중이면 버린다)
  // 603차 +2: 차례대로 붙이기(차례를 정하는 동안은 단추를 끄고 다시 부르면 버린다)와 차례가 달라졌을 때 다시 보기
  // 606차 +1: 묶음의 조각을 받아 나누기(받는 동안 다시 부르지 않는다)
  // 608차 +1: 설치도의 조각을 받아 재기(〃)
  // 619차 +3: QR로 찾기(다시 누르면 그만둔다) · 남은 것의 표 셋(보고 있는 것을 그대로 낸다 — 거듭 눌러도 같은 파일)
  // 621차 +2: 이 한 장 다시 만들기(바쁨 깃발로 한 번만)와 3D에서 고른 부품 다시 만들기(〃)
  'app/shopview.ts': 20,
  // 619차 카메라 켜기와 사진 고르기(앞의 것은 차례가 지나 버리고 카메라를 끈다)
  'app/scan.ts': 2,
  // 603차 조립 설명서: 고친 차례 적기(가구를 되살린 뒤에 그때의 값을 적는다). 인쇄는 그사이 목록이 바뀌면 버린다
  'app/stepview.ts': 1,
  // 605차 견적서: 다시 셈하기(차례가 지난 것은 버린다), 만들기(만드는 동안 단추를 끈다), 그림 채우기, 로고 읽기(그사이 바뀌면 버린다)
  'app/quoteview.ts': 6,
  // 620차 공정 시간과 납기: 다시 셈하기 셋(차례가 지난 것은 버린다)과 표 받기 둘(보고 있는 것을 그대로 낸다). 걸린 시간 적기와 현장마다의 날의 칸은 받는 갈래를 단 줄이라 세지 않는다
  'app/leadview.ts': 5,
  // 622차 칠하기: 표 받기 둘(보고 있는 것을 그대로 낸다)
  'app/paintview.ts': 2,
  // 623차 문의 경첩과 쇼바: 값을 고치면 다시 셈하기 셋과 적어 두기(차례가 지난 것은 버린다)
  // 626차 +1: 다른 화면에서 고친 값이 들었으면 다시 셈하기(〃)
  'app/hingeview.ts': 5,
  // 624차 라우터 프로그램: 값을 고치면 다시 짓기(차례가 지난 것은 버린다)와 묶어 받기(누를 때마다 한 벌)
  'app/routeview.ts': 2,
  // 625차 콘센트와 전선 구멍: 판 찾기 둘과 적어 두기, 짓기(하는 동안 단추를 끄고, 바쁘면 돌아간다). 서랍과 레일: 값을 고치면 다시 셈하기와 적어 두기(차례가 지난 것은 버린다)
  // 632차 +1: 차례로 다시 할 때 셈을 시작하고 마지막 셈을 기다린다
  'app/holeview.ts': 5,
  // 627차 상판을 나누고 잇기: 상판 찾기 둘과 자리 찾기 셋(차례가 지난 것은 버린다), 적어 두기, 짓기(하는 동안 단추를 끄고, 바쁘면 돌아간다)
  'app/topview.ts': 7,
  // 626차 +1: 〃
  // 626차 가구마다 확인: 답 모으기(차례가 지난 것은 버린다. 모으는 중이면 끝난 다음 한 번 더)
  'app/surveyview.ts': 4,
  'app/railview.ts': 5,
  // 630차 가전이 들어갈 자리: 답 다시 셈하기(차례가 지난 것은 버린다), 적어 두기(그때의 값을 적는다), 표 읽기와 3D에서 고른 둘레(그사이 바뀌었으면 버린다)
  'app/nicheview.ts': 13,
  // 631차 벽에 다는 장의 고정: 답 다시 셈하기(차례가 지난 것은 버린다), 적어 두기(적는 그때의 기억을 고친다), DXF 짓기
  'app/hangview.ts': 14,
  // 632차 가구 속의 조명: 답 다시 셈하기(차례가 지난 것은 버린다), 적어 두기(적는 그때의 기억을 고친다), 홈과 구멍을 낸 가구 짓기(짓는 동안 막는다)
  // 633차 +1: 조립 설명서나 작업 묶음이 답을 기다릴 때 셈을 시작하고 마지막 셈을 기다린다
  'app/lightview.ts': 19,
  // 634차 이어진 장의 폭 나누기: 줄 다시 읽기(차례가 지난 것은 버린다), 적어 두기(적는 그때의 기억을 고친다), 지어 보기와 짓기(짓는 동안 막는다)
  // 635차 +3: 줄째로 바꿀 높이와 깊이, 그대로 둘 끝, 그대로 둘 장 적어 두기(〃)
  // 636차 +2: 함께 나눌 옆 벽의 줄과 그 길이 적어 두기(〃)
  'app/rowview.ts': 23,
  // 636차 앞판의 줄과 틈 맞추기: 앞판 다시 읽기(차례가 지난 것은 버린다), 적어 두기(적는 그때의 기억을 고친다), 지어 보기와 짓기(짓는 동안 막는다)
  // 637차 +1: 짠 문의 가운데 가로대가 따라갈 것 적어 두기(〃)
  'app/frontview.ts': 16,
  // 638차 장 안의 선반 · 서랍 · 칸막이: 장 다시 읽기(차례가 지난 것은 버린다), 적어 두기(적는 그때의 기억을 고친다), 지어 보기와 짓기(짓는 동안 막는다)
  // 639차: 서랍의 줄을 고친 것도 적는 그때의 기억을 고친다 +1
  // 640차: 문을 서랍으로 · 되돌리기(〃), 레일을 철물로 세기(같은 것을 거듭 세도 같다) +3
  'app/insideview.ts': 18,
  // 637차 짠 문의 홈과 장부: 문 다시 읽기(차례가 지난 것은 버린다), 적어 두기(적는 그때의 기억을 고친다), 지어 보기와 짓기(짓는 동안 막는다)
  'app/doorview.ts': 12,
  // 635차 SketchUp으로 되돌리기: 파일 만들기(만드는 동안 단추를 끄고, 바쁘면 돌아간다)
  'app/backview.ts': 1,
  // 633차 위에서 놓는 인덕션과 개수대: 답 다시 셈하기(차례가 지난 것은 버린다), 적어 두기(적는 그때의 기억을 고친다), 구멍을 낸 가구 짓기(짓는 동안 막는다)
  'app/dropview.ts': 15,
  // 606차 포장과 출고: 다시 모으기(차례가 지난 것은 버린다)와 고른 것 적기
  'app/loadview.ts': 3,
  // 608차 설치도: 다시 재기 둘(차례가 지난 것은 버린다), 고른 것 적기 셋(그때의 값을 적는다), 차례 옮기기 둘(적은 다음의 차례로 다시 그린다)
  'app/installview.ts': 7,
  // 609차 여러 현장: 이 파일 넣기 · 다른 파일 더하기 둘(나중 것만 받는다 — 읽는 동안 단추를 끈다) · 저장한 모음 열기 · 다른 현장으로 더하기 · 인쇄, 작업장 화면 열기(열려 있으면 그만둔다)
  'app/poolview.ts': 6,
  // 610차 가진 재료와 발주: 엑셀 파일 만들기(만드는 동안 다시 누르면 아무 일 없음), 장부 CSV와 장부 파일 읽기(읽은 다음 그때의 장부에 한 번에 적는다. 나중에 고른 파일이 뒤에 적힌다)
  'app/stockview.ts': 3,
  // 611차 나란한 문짝의 무늬 잇기: 찾기 셋(차례가 지난 것은 버린다)과 나눌 데마다의 장수 세기 둘(같은 셈이면 다시 하지 않는다)
  'app/matchview.ts': 5,
  // 613차 철물 구멍의 틀: 견주기 셋(차례가 지난 것은 버린다)과 틀 파일 읽기(끝나면 더하기만 한다)
  'app/setsview.ts': 4,
  // 614차 크기를 바꾼 가구: 재기 셋 · 짓기 넷 · 모으기 · 벌마다 짓기 · 표 읽기(거듭 누르면 앞의 것은 차례가 지나 버린다)
  // 615차 +1: 얹은 선반을 맞추거나 풀고 다시 짓기(〃)
  'app/resizeview.ts': 11,
  // 615차 마감 바꿔 보기: 갈래 찾기 둘(차례가 지나면 버린다) · 나란히 세우기(〃) · 셈하기와 그 안으로 보기(하는 동안 단추를 끄고, 바쁘면 돌아간다) · 제안서의 조각 받기 둘. 제안서: 방향 더하기 · 인쇄(바쁘면 돌아간다)
  // 616차 +1: 넣은 그림 줄이기(그사이 목록이 바뀌었으면 넣지 않는다)
  'app/finishview.ts': 8,
  // 616차 현장 벽에 맞추기: 다시 재기 셋과 문 열어 보기 셋(차례가 지난 것은 버린다) · 고른 것 적기(그때의 값을 적는다) · 짓기(하는 동안 단추를 끄고, 바쁘면 돌아간다) · 파일 읽기 · DXF(차례가 지났으면 버린다)
  // 626차 +1: 누른 가구의 벽을 고르고 문과 서랍을 다시 보기(〃)
  // 629차 +1: 귀의 장의 벽을 바꾼 다음 문과 서랍을 다시 보기(〃)
  // 632차 +1: 차례로 다시 할 때 셈을 시작하고 마지막 셈을 기다린다
  'app/fitview.ts': 11,
  'app/proposalview.ts': 2,
  // 604차 만들기 전 점검: 다시 점검하기(차례가 지난 것은 버린다)와 인쇄(그사이 바뀌면 버린다)
  // 618차 +1: 재질마다의 값을 고친 다음 다시 점검하기(〃)
  // 626차 +1: 다른 화면에서 고친 값이 여기의 답에 들었으면 다시 점검하기(차례가 지난 것은 버린다)
  'app/checkview.ts': 8,
  // 599차: 엑셀 파일 만들기(만드는 동안은 다시 눌러도 하나만)와 서식 파일 읽기(목록이 바뀌면 버리고, 나중에 고른 파일이 뒤에 더해진다)
  // 600차 +1: 업체의 견본 읽기(다른 견본을 고르면 앞의 것은 버린다)
  'app/orderview.ts': 3,
  // 600차 도면 한 벌: 재기 셋(탭을 열 때 · 멈춘 뒤 · 끝난 뒤 — 다시 부르면 앞의 것은 그만둔다), 인쇄와 DXF 둘(그리는 동안은 단추가 취소이고 저장은 쓸 수 없다)
  'app/sheetsview.ts': 5,
  // 598차: 가구를 나누고 철물을 셀 때까지 기다리기(ready는 한 번만 돌고, 목록이 바뀌면 버린다), 값 파일 읽기(목록이 바뀌면 버리고, 나중에 고른 파일이 뒤에 적힌다)
  'app/costview.ts': 2,
  // 597차: 뺄 것이 바뀌면 다시 견주기(start가 앞 워커를 먼저 끝낸다)
  'app/versusview.ts': 1,
  // 596차: 철물 세기(ready는 한 번만 돌고, 목록이 바뀌면 버린다)
  'app/goodsview.ts': 1,
  // 593차 +2: 되돌리기(목록이 바뀌면 버리고, 두 번 눌러도 같은 것을 되살린다)와 고친 것 적기(되살린 뒤에 그때의 값을 적는다)
  // 594차 +1: 번호를 정할 때까지 기다리기 전에 나누기 시작(ready는 한 번만 돈다)
  // 597차 +1: 뺄 것이 바뀌어 처음부터 나누기와 지운 뒤의 초점 둘을 더하고, 고친 것 적기는 부른 쪽이 기다린다(ready는 한 번만 돈다)
  // 621차 +1: 겹쳐 놓인 묶음 찾기(다시 나누면 앞의 것을 버린다)
  'app/furnview.ts': 6,
  'app/packview.ts': 1,
  'app/sizeview.ts': 1,
  // 565차 재단 배치 둘(배치하기·배치 DXF 저장 — 도는 동안은 단추가 취소로 바뀌고 저장은 버린다)
  // 612차 +2: 켜는 차례의 합을 나눠 셈하기 둘(그릴 때와 펼 때 — 셈한 장은 다시 셈하지 않고, 다시 배치했으면 버린다)
  'app/nestview.ts': 4,
  // 손질 결과 주기 둘(쥐어 둔 결과·손질이 끝난 결과)
  'app/release.ts': 2,
  // SKP STL 변환 쪽 차례 돌리기 둘(파일 넣기·다시 처리 — pump는 running 깃발로 겹치지 않고, 늦은 차례의 결과는 round로 버린다. 연타는 tests/convert/page)
  'convert/queue.ts': 2,
};
const isComment = (t: string): boolean => t.startsWith('*') || t.startsWith('/*') || t.startsWith('//');

describe('261차: 연타·재진입 자리(소스 글)', () => {
  it('기다리지 않고 부르는 자리는 표의 파일·수 그대로이고, 고친 줄 셋(그림 저장 바쁨 깃발·닫은 상자, 다시 주기 차례, 덮개를 숨길 때 다시 손질 잇기)이 있다', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    const found: Record<string, number> = {};
    for (const f of files)
      for (const line of read(f).split('\n')) if (!isComment(line.trim()) && VOID_CALL.test(line)) found[f] = (found[f] ?? 0) + 1;
    expect(found).toEqual(VOIDS);
    // 그림 저장 상자: 그리는 동안 다른 버튼·다시 연 상자의 버튼은 거절, 그리는 사이 닫은 상자의 그림은 내보내지 않음, 깃발은 finally에서 풂
    const ex = read('app/exporter.ts');
    expect(ex).toMatch(/if \(!c \|\| this\.busy\) return;\n\s*const own = this\.el;\n/);
    expect(ex).toMatch(/const blob = paper \? await renderPaper\([^\n]*\) : made \?\? \(await renderExport\([^\n]*\n(?:\s*\/\/.*\n)*\s*if \(this\.el !== own\) return;\n/);
    expect(ex).toMatch(/\} finally \{\n\s*this\.busy = false;\n\s*btn\.disabled = false;\n/);
    // 다시 주기 차례: fill·start마다 오르고, apply는 제 차례일 때만 몫을 끝낸다
    const rel = read('app/release.ts');
    expect(rel.match(/this\.round\+\+;/g)).toHaveLength(2);
    expect(rel).toMatch(/const round = this\.round;/);
    expect(rel).toContain('if (round === this.round) this.partDone(src, textures);');
    // 덮개를 숨기는 한 자리(다 열림·실패·「취소」)에서 멈춘 다시 손질을 잇는다 — openBlob 끝의 따로 잇기는 없다
    const app = read('app/app.ts');
    const at = app.indexOf('  private setBusy(');
    expect(app.slice(at, app.indexOf('    if (name !== null) {', at))).toMatch(/keep\?\.\(\);\n(?:\s*\/\/.*\n)*\s*if \(name === null\) this\.ctxWatch\?\.resume\(\);\n/);
    expect(app.match(/ctxWatch\?\.resume\(\)/g)).toHaveLength(1);
  });
});

// ───────────────────────── 해석 워커를 같은 스레드에서(exportfail259 꼴) ─────────────────────────

/** 지금 해석 워커(ParseClient가 만든 것 — 끝내면 null) */
let current: FakeParseWorker | null = null;
/** 워커 쪽 self 흉내: 워커 모듈이 onmessage를 달고 postMessage로 답한다 */
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
/** 해석 워커 흉내(같은 스레드). 풀기·지문 워커는 만들지 못한다(해석기가 같은 스레드에서 푼다) */
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    current = this;
  }
  postMessage(data: unknown): void {
    if (this.dead) return;
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  deliver(data: unknown): void {
    if (!this.dead) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
  }
}

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 약속만 비운다(이벤트 고리를 넘기지 않음 — 공용 규칙 13번 예외) */
const micro = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  exportDialog: { isOpen: boolean } | null;
  /** 문맥 잃음·되찾음 지켜보기(release.ts — 멈춘 다시 손질·도는 손질) */
  ctxWatch: { paused: false | 'restore' | 'fill'; job: unknown } | null;
  recent: RecentStore;
  els: { busy: HTMLElement; start: HTMLElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  openUrl(url: string, name?: string): Promise<void>;
  refreshRecent(): Promise<void>;
  closeNotice(): void;
}

const SAMPLE = sampleSkpBytes();
const skp = (name: string): File => new File([SAMPLE as BlobPart], name);
const undo: (() => void)[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let app: Inner;
/** 문서를 화면에 올린 수(setDoc — 같은 일을 두 번 하지 않음) */
let setDocs = 0;

/** (다) 여는 중 덮개·해석 표시가 남지 않음 */
const idle = (a: Inner, what: string): void => void expect.soft([a.els.busy.hidden, a.busy, a.parsingSeq], `${what} — 여는 중 덮개·해석 표시가 남지 않음`).toEqual([true, false, 0]);

/** 알림 상자: [보이는가, 보이는 글] */
const notice = (a: Inner): [boolean, string] => (a.els.notice.hidden ? [false, ''] : [true, a.els.notice.textContent ?? '']);

/** 그림 저장 상자와 그 안 버튼 */
const dialogEl = (): HTMLElement | null => document.querySelector<HTMLElement>('.export-dialog');
const dialogBtn = (label: string): HTMLButtonElement => {
  const b = [...(dialogEl()?.querySelectorAll<HTMLButtonElement>('.ex-acts button') ?? [])].find((x) => (x.textContent ?? '').includes(label));
  expect(b, `그림 저장 상자의 「${label}」 버튼`).toBeTruthy();
  return b!;
};
const closeDialog = (): void => dialogEl()?.querySelector<HTMLButtonElement>('.ex-head button')?.click();

/** 통계: 상자가 성공했다고 알린 갈래(host.track) */
const tracked: string[] = [];

/** 도구 막대 「그림 저장」 버튼을 눌러 상자를 연다 */
async function openDialog(a: Inner): Promise<void> {
  const b = document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]');
  expect(b, '도구 막대 「그림 저장」 버튼').toBeTruthy();
  b!.click();
  await until(() => !!dialogEl(), '그림 저장 상자가 열리기를');
  const host = (a.exportDialog as unknown as { host: { track(kind: string): void; wrapped?: true } }).host;
  if (!host.wrapped) {
    const orig = host.track.bind(host);
    host.track = (kind: string) => {
      tracked.push(kind);
      orig(kind);
    };
    host.wrapped = true;
  }
  await settle();
}

/** 끌어다 놓기(창 어디에나 — 앱의 drop 듣기) */
function dropFile(f: File): void {
  const ev = new Event('drop', { cancelable: true });
  Object.defineProperty(ev, 'dataTransfer', { value: { types: ['Files'], files: [f] } });
  window.dispatchEvent(ev);
}

/** 최근 문서 저장소 흉내(이 브라우저의 IndexedDB 대신): 목록 읽기는 부른 때의 목록을 들고, 붙잡아 두면 먼저 부른 것부터 풀린다(IndexedDB 기록 차례) */
class MemBackend implements RecentBackend {
  rows = new Map<string, RecentEntry>();
  bytes = new Map<string, Blob>();
  gate: (() => void)[] | null = null;
  async entries(): Promise<RecentEntry[]> {
    const now = [...this.rows.values()].map((e) => ({ ...e }));
    if (this.gate) await new Promise<void>((r) => this.gate!.push(r));
    return now;
  }
  async put(entry: RecentEntry, data: RecentData): Promise<void> {
    this.rows.set(entry.id, { ...entry });
    this.bytes.set(entry.id, data instanceof Blob ? data : new Blob([data]));
  }
  async touch(entry: RecentEntry): Promise<void> {
    this.rows.set(entry.id, { ...entry });
  }
  async data(id: string): Promise<Blob | null> {
    return this.bytes.get(id) ?? null;
  }
  async dataKeys(): Promise<string[]> {
    return [...this.bytes.keys()];
  }
  async remove(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      this.rows.delete(id);
      this.bytes.delete(id);
    }
  }
  async clear(): Promise<void> {
    this.rows.clear();
    this.bytes.clear();
  }
}

/**
 * 그림 저장 가짜: 코어 toBlob을 붙잡아 두고(부른 수 shots — 한 뷰어를 겹쳐 찍었는지), 그림 풀기·캔버스 toBlob·공유·내려받기를 흉내 낸다.
 * 내려받기 주소를 4초 뒤 거두는 시계는 끝에 불러 끈다(가짜 주소를 되돌린 뒤 돌지 않게 — exportfail259 꼴)
 */
async function withExport(a: Inner, run: (x: { shots: () => number; go: () => Promise<void>; downloads: { name: string }[]; shares: () => number }) => Promise<void>): Promise<void> {
  const v = a.viewer!;
  let shots = 0;
  let shares = 0;
  let gate: (() => void)[] = [];
  v.toBlob = () => {
    shots++;
    return new Promise<Blob>((r) => gate.push(() => r(new Blob([new Uint8Array(8)], { type: 'image/png' }))));
  };
  const go = async (): Promise<void> => {
    const g = gate;
    gate = [];
    for (const r of g) r();
    await settle();
  };
  const bitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, writable: true, value: async () => ({ width: 4, height: 3, close() {} }) });
  const toBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, cb: BlobCallback) {
    setTimeout(() => cb(new Blob([new Uint8Array(8)], { type: 'image/png' })), 0);
  } as typeof toBlob;
  const nav = navigator as unknown as Record<string, unknown>;
  Object.defineProperty(nav, 'canShare', { configurable: true, value: () => true });
  Object.defineProperty(nav, 'share', { configurable: true, value: async () => void shares++ });
  const click = HTMLAnchorElement.prototype.click;
  const downloads: { name: string }[] = [];
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download });
  };
  const timers = vi.spyOn(globalThis, 'setTimeout');
  try {
    await run({ shots: () => shots, go, downloads, shares: () => shares });
  } finally {
    await go();
    closeDialog();
    a.closeNotice();
    tracked.length = 0;
    for (const [i, c] of timers.mock.calls.entries())
      if (c[1] === 4000) {
        (c[0] as unknown as () => void)();
        clearTimeout(timers.mock.results[i]!.value as ReturnType<typeof setTimeout>);
      }
    timers.mockRestore();
    HTMLAnchorElement.prototype.click = click;
    Reflect.deleteProperty(nav, 'share');
    Reflect.deleteProperty(nav, 'canShare');
    HTMLCanvasElement.prototype.toBlob = toBlob;
    if (bitmap) Object.defineProperty(globalThis, 'createImageBitmap', bitmap);
    else Reflect.deleteProperty(globalThis, 'createImageBitmap');
    delete v.toBlob;
  }
}

describe('261차: 실제 앱 — 두 번 누르거나 끝나기 전에 또 시작해도 한 번만 하거나 마지막 것이 이기고, 덮개·막음·멈춘 손질이 남지 않는다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·속성 사전 칸·그림 저장)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/dimmarks'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
    // 해석 워커 모듈: 맨 위에서 self를 쥐므로(const ctx = self) 불러오는 동안만 self를 흉내 칸으로
    const selfDesc = Object.getOwnPropertyDescriptor(globalThis, 'self');
    Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
    try {
      await import('../../src/worker/parse.worker');
    } finally {
      if (selfDesc) Object.defineProperty(globalThis, 'self', selfDesc);
      else Reflect.deleteProperty(globalThis, 'self');
    }
    expect(typeof scope.onmessage).toBe('function');
    vi.stubGlobal('Worker', FakeParseWorker);
    // jsdom Blob에는 arrayBuffer가 없다(해석기가 읽는다 — FileReader로)
    if (typeof Blob.prototype.arrayBuffer !== 'function') {
      Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
        return new Promise((ok, fail) => {
          const fr = new FileReader();
          fr.onload = () => ok(fr.result as ArrayBuffer);
          fr.onerror = () => fail(fr.error);
          fr.readAsArrayBuffer(this);
        });
      };
      undo.push(() => Reflect.deleteProperty(Blob.prototype, 'arrayBuffer'));
    }
    // 임시 주소(jsdom에 없다 — 문서의 견본·미리보기, 그림 저장)
    const u = URL as unknown as Record<string, unknown>;
    const saved = [u.createObjectURL, u.revokeObjectURL];
    let n = 0;
    u.createObjectURL = (): string => `blob:r261/${++n}`;
    u.revokeObjectURL = (): void => undefined;
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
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
    const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
    const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
    const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
    const onWinRejection = (e: PromiseRejectionEvent): void => void uncaught.push(`창 약속 거부: ${String(e.reason)}`);
    process.on('unhandledRejection', onRejection);
    process.on('uncaughtException', onException);
    window.addEventListener('error', onWinError);
    window.addEventListener('unhandledrejection', onWinRejection);
    undo.push(() => {
      process.off('unhandledRejection', onRejection);
      process.off('uncaughtException', onException);
      window.removeEventListener('error', onWinError);
      window.removeEventListener('unhandledrejection', onWinRejection);
    });
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const s = new SkpViewerApp(root);
    s.mount();
    app = s as unknown as Inner;
    // 문서를 화면에 올린 수를 센다(앱 안 부름 this.setDoc — 인스턴스 칸이 원형을 가린다)
    const inner = s as unknown as { setDoc: (...x: unknown[]) => unknown };
    const setDoc = inner.setDoc.bind(s);
    inner.setDoc = (...x: unknown[]) => {
      setDocs++;
      return setDoc(...x);
    };
    expect(await app.ensureViewer()).toBe(true);
    await until(() => !!app.measureTool && !!app.ctxWatch, '측정 도구·문맥 복구 지켜보기를 만드는 중');
    await settle();
    const b = [...app.els.start.querySelectorAll('button')].find((x) => (x.textContent ?? '').trim() === '예제 열기');
    b!.click();
    await until(() => !!app.doc && !app.busy, '예제를 여는 중');
    await settle();
    expect(app.doc?.name).toBe(SAMPLE_NAME);
  });
  afterAll(() => {
    app?.measureTool?.dispose();
    app?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('열기 — 「예제 열기」 두 번·예제를 여는 사이 끌어다 놓기: 한 번만 올리고 마지막 것이 이기며 덮개·알림이 남지 않는다', async () => {
    const a = app;
    const errs = uncaught.length;
    const sb = document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="예제 열기"]')!;
    // 같은 버튼 두 번: 둘째가 첫째를 대신한다(차례 번호 — 첫째의 예제는 만들고 버림)
    const n0 = setDocs;
    const before = a.doc;
    sb.click();
    sb.click();
    await until(() => !a.busy && a.doc !== before, '「예제 열기」 두 번');
    await settle();
    expect.soft([setDocs - n0, a.doc?.name, notice(a)[0]], '「예제 열기」 두 번 — 한 번 올림·알림 없음').toEqual([1, SAMPLE_NAME, false]);
    idle(a, '「예제 열기」 두 번');
    // 예제를 만드는 사이 파일을 끌어다 놓음: 놓은 파일이 이긴다
    const n1 = setDocs;
    sb.click();
    dropFile(skp('drop.skp'));
    await until(() => !a.busy && a.doc?.name === 'drop.skp', '예제를 여는 사이 끌어다 놓기');
    await settle();
    expect.soft([setDocs - n1, a.doc?.name, notice(a)[0]], '예제를 여는 사이 끌어다 놓기 — 놓은 파일만 올림').toEqual([1, 'drop.skp', false]);
    idle(a, '예제를 여는 사이 끌어다 놓기');
    expect.soft(document.activeElement?.isConnected, '(라) 초점이 붙은 칸에').toBe(true);
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('여는 사이 「취소」·뒤 열기가 받지 못함: 앞 문서가 그대로면 열기가 멈춘 다시 손질을 잇는다(전에는 멈춘 채 남았다)', async () => {
    const a = app;
    const errs = uncaught.length;
    const w = a.ctxWatch!;
    const prev = a.doc;
    const fetchDesc = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
    try {
      // 큰 모형의 다시 손질이 도는 중(흉내 — 도는 손질 하나): 새 파일을 열면 멈춘다
      w.job = { cancel() {} };
      const p = a.openFile(skp('b.skp'));
      expect.soft(w.paused, '여는 동안 다시 손질을 멈춤').toBe('restore');
      document.querySelector<HTMLButtonElement>('.busy .mini-btn')!.click();
      await p;
      await settle();
      expect.soft([w.paused, a.doc === prev, notice(a)[0]], '「취소」 뒤 — 앞 문서 그대로, 다시 손질을 잇는다').toEqual([false, true, false]);
      idle(a, '「취소」');
      // 여는 사이 주소의 파일을 열었는데 받지 못함(뒤 열기가 앞 열기를 밀어낸 뒤 실패)
      w.job = { cancel() {} };
      const q = a.openFile(skp('c.skp'));
      expect.soft(w.paused, '여는 동안 다시 손질을 멈춤(둘째)').toBe('restore');
      Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: async () => Promise.reject(new TypeError('Failed to fetch')) });
      await a.openUrl('/opencad-skp/missing.skp', 'missing.skp');
      await q;
      await settle();
      const [shown, text] = notice(a);
      expect.soft([w.paused, a.doc === prev, shown, text.includes('missing.skp')], '뒤 열기가 받지 못함 — 알리고 앞 문서 그대로, 다시 손질을 잇는다').toEqual([false, true, true, true]);
      idle(a, '뒤 열기가 받지 못함');
    } finally {
      if (fetchDesc) Object.defineProperty(globalThis, 'fetch', fetchDesc);
      else Reflect.deleteProperty(globalThis, 'fetch');
      w.paused = false;
      w.job = null;
      a.closeNotice();
    }
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('최근 문서 — 목록을 그리는 사이 또 그림·열기 두 번·✕ 두 번·「모두 지우기」 두 번: 줄은 한 벌, 한 번만 열고 덮개가 남지 않는다', async () => {
    const a = app;
    const errs = uncaught.length;
    const mem = new MemBackend();
    const saved = a.recent;
    (a as unknown as { recent: RecentStore }).recent = new RecentStore(mem);
    const rows = (): string[] => [...document.querySelectorAll('.recent-list .recent-name')].map((x) => x.textContent ?? '');
    const keep = async (name: string, ago: number): Promise<void> =>
      mem.put({ id: recentId(name, SAMPLE.byteLength), name, size: SAMPLE.byteLength, time: Date.now() - ago }, new Blob([SAMPLE as BlobPart]));
    try {
      await keep('r1.skp', 0);
      await keep('r2.skp', 60_000);
      await a.refreshRecent();
      expect(rows()).toEqual(['r1.skp', 'r2.skp']);
      // 목록을 읽는 사이 한 줄을 지우고 또 그림(먼저 부른 목록부터 풀린다 — IndexedDB 기록 차례): 마지막 목록 한 벌
      mem.gate = [];
      const p1 = a.refreshRecent();
      await mem.remove([recentId('r2.skp', SAMPLE.byteLength)]);
      const p2 = a.refreshRecent();
      await micro();
      expect.soft(mem.gate.length, '목록 읽기 둘이 붙잡힘').toBe(2);
      const g = mem.gate;
      mem.gate = null;
      for (const r of g) r();
      await Promise.all([p1, p2]);
      expect.soft(rows(), '겹쳐 그려도 마지막 목록 한 벌').toEqual(['r1.skp']);
      // 같은 줄 「열기」 두 번: 한 번만 올린다(차례 번호 — 첫째는 바이트를 읽은 뒤 버림)
      const n0 = setDocs;
      const open = document.querySelector<HTMLButtonElement>('.recent-open')!;
      open.click();
      open.click();
      await until(() => !a.busy && a.doc?.name === 'r1.skp', '최근 문서 열기 두 번');
      await settle();
      expect.soft([setDocs - n0, notice(a)[0], rows()], '최근 문서 열기 두 번 — 한 번 올림·알림 없음·줄 한 벌').toEqual([1, false, ['r1.skp']]);
      idle(a, '최근 문서 열기 두 번');
      // ✕ 두 번(같은 줄): 그 줄만 지운다(두 번 지워도 같음)
      await keep('r2.skp', 60_000);
      await a.refreshRecent();
      expect(rows()).toEqual(['r1.skp', 'r2.skp']);
      const del = document.querySelector<HTMLButtonElement>('.recent-del')!;
      del.click();
      del.click();
      await settle();
      expect.soft([rows(), [...mem.rows.keys()]], '✕ 두 번 — 그 줄만 지움').toEqual([['r2.skp'], [recentId('r2.skp', SAMPLE.byteLength)]]);
      // 「모두 지우기」 두 번: 빈 목록·카드 숨김
      const clr = document.querySelector<HTMLButtonElement>('.recent-clear')!;
      clr.click();
      clr.click();
      await settle();
      expect.soft([rows(), document.querySelector<HTMLElement>('section.recent')?.hidden], '「모두 지우기」 두 번 — 빈 목록·카드 숨김').toEqual([[], true]);
    } finally {
      mem.gate = null;
      (a as unknown as { recent: RecentStore }).recent = saved;
      await a.refreshRecent();
      a.closeNotice();
    }
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('그림 저장 — 같은 버튼 두 번·그리는 사이 다른 버튼: 한 뷰어를 한 번만 찍고 둘째는 거절(내려받기 하나·공유 없음)', async () => {
    const a = app;
    const errs = uncaught.length;
    await withExport(a, async (x) => {
      await openDialog(a);
      // 같은 버튼 두 번: 누르는 동안 막힌다(그대로)
      const png = dialogBtn('PNG 저장');
      png.click();
      png.click();
      expect.soft([x.shots(), png.disabled], '「PNG 저장」 두 번 — 한 번 찍음·막음').toEqual([1, true]);
      await x.go();
      expect.soft([x.shots(), x.downloads.length, tracked, dialogEl()], '「PNG 저장」 두 번 — 내려받기 하나·상자 닫힘').toEqual([1, 1, ['png'], null]);
      // 그리는 사이 「공유」: 한 뷰어를 겹쳐 찍지 않는다(투명 배경 두 장의 바탕·화소 비율이 섞인다) — 둘째는 거절
      tracked.length = 0;
      x.downloads.length = 0;
      await openDialog(a);
      dialogBtn('PNG 저장').click();
      dialogBtn('공유').click();
      expect.soft(x.shots(), '그리는 사이 「공유」 — 겹쳐 찍지 않음').toBe(2);
      await x.go();
      expect.soft([x.shots(), x.downloads.length, x.shares(), tracked], '그리는 사이 「공유」 — 내려받기 하나·공유 없음').toEqual([2, 1, 0, ['png']]);
    });
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('그림 저장 — 그리는 사이 상자를 닫고 다시 열기: 닫은 상자의 그림은 내보내지 않고 다시 연 상자는 그대로(초점도), 그 사이 누른 것은 거절 뒤 다시 누르면 된다', async () => {
    const a = app;
    const errs = uncaught.length;
    await withExport(a, async (x) => {
      await openDialog(a);
      dialogBtn('PNG 저장').click();
      closeDialog();
      expect.soft(dialogEl(), '✕로 닫음').toBeNull();
      await openDialog(a);
      const box = dialogEl();
      // 앞 그림을 그리는 중에 다시 연 상자의 「PNG 저장」: 거절(겹쳐 찍지 않음)
      dialogBtn('PNG 저장').click();
      expect.soft(x.shots(), '다시 연 상자에서 누름 — 겹쳐 찍지 않음').toBe(1);
      await x.go();
      expect.soft(
        [x.downloads.length, tracked, dialogEl() === box, a.exportDialog?.isOpen, !!box?.contains(document.activeElement), box?.querySelector('.ex-status')?.textContent],
        '앞 그림이 끝남 — 닫은 상자의 그림은 내보내지 않고 다시 연 상자·초점은 그대로',
      ).toEqual([0, [], true, true, true, '']);
      expect.soft(box ? [...box.querySelectorAll<HTMLButtonElement>('.ex-acts button')].filter((b) => b.disabled).length : -1, '(다) 다시 연 상자의 버튼 막음 없음').toBe(0);
      // 다시 누르면 된다
      if (box) {
        dialogBtn('PNG 저장').click();
        await x.go();
        expect.soft([x.shots(), x.downloads.length, tracked, dialogEl()], '다시 누름 — 내려받기 하나·상자 닫힘').toEqual([2, 1, ['png'], null]);
      }
    });
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });

  it('그림 저장 — 그리는 사이 다른 파일이 열림(상자가 닫힘): 앞 문서의 그림을 새 문서 이름으로 내보내지 않는다', async () => {
    const a = app;
    const errs = uncaught.length;
    await withExport(a, async (x) => {
      await openDialog(a);
      const was = a.doc?.name;
      dialogBtn('PNG 저장').click();
      await a.openFile(skp('other.skp'));
      await settle();
      expect.soft([a.doc?.name, dialogEl()], '새 문서 — 상자 닫힘').toEqual(['other.skp', null]);
      await x.go();
      expect.soft([x.downloads.map((d) => d.name), tracked], `앞 문서(${was})의 그림 — 내보내지 않음`).toEqual([[], []]);
      idle(a, '그리는 사이 다른 파일');
    });
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부 없음').toEqual([]);
  });
});

// ───────────────────────── (ㄷ) 문맥 잃음·되찾음(ContextWatch) ─────────────────────────

/** 손질 워커 흉내(받은 요청은 버리고 emit으로 답한다) */
class FakeRecolorWorker {
  static all: FakeRecolorWorker[] = [];
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  constructor() {
    FakeRecolorWorker.all.push(this);
  }
  postMessage(): void {}
  terminate(): void {}
  emit(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent);
  }
}

/** 가짜 뷰어(코어 Viewer3d의 일부 — release.test 꼴): 기다리는 무늬를 받으면 지우고, holdNext번 setTexture는 붙잡아 둔다(풀 때 코어 답을 정한다) */
class GateViewer implements WatchViewer {
  scene: Scene3d | null = null;
  missTex = new Set<string>();
  pending = false;
  holdNext = 0;
  held: ((ok: boolean) => void)[] = [];
  private lostCb: (() => void) | null = null;
  private restoreCb: ((need: ContextRestoreNeed) => unknown) | null = null;
  private doneCb: (() => void) | null = null;
  get restoreNeed(): ContextRestoreNeed | null {
    return this.missTex.size ? { meshes: [], textures: [...this.missTex] } : null;
  }
  get restorePending(): boolean {
    return this.pending;
  }
  onContextLost(cb: () => void): () => void {
    this.lostCb = cb;
    return () => (this.lostCb = null);
  }
  onContextRestore(cb: (need: ContextRestoreNeed) => unknown): () => void {
    this.restoreCb = cb;
    return () => (this.restoreCb = null);
  }
  onContextRestoreDone(cb: () => void): () => void {
    this.doneCb = cb;
    return () => (this.doneCb = null);
  }
  restoreTexture(id: string): Promise<boolean> {
    return this.give(id);
  }
  setTexture(id: string): Promise<boolean> {
    if (this.holdNext > 0) {
      this.holdNext--;
      return new Promise((r) => this.held.push(r));
    }
    return this.give(id);
  }
  private give(id: string): Promise<boolean> {
    if (!this.missTex.delete(id)) return Promise.resolve(false);
    return Promise.resolve().then(() => {
      this.check();
      return true;
    });
  }
  lose(): void {
    this.pending = true;
    this.lostCb?.();
  }
  restore(wait: string[]): void {
    this.pending = true;
    for (const id of wait) this.missTex.add(id);
    void this.restoreCb?.(this.restoreNeed ?? { meshes: [], textures: [] });
    this.check();
  }
  private check(): void {
    if (!this.pending || this.restoreNeed) return;
    this.pending = false;
    this.doneCb?.();
  }
}

describe('261차: 문맥 잃음·되찾음 — 손질 결과를 주는 사이 또 잃었다 되찾음(release.ts apply 재진입)', () => {
  it('앞 차례의 결과 주기가 늦게 끝나도 새 차례 몫을 끝내지 않는다: 새 손질이 다 주면 안내를 거두고 「평균색」 경고가 남지 않는다', async () => {
    FakeRecolorWorker.all = [];
    const v = new GateViewer();
    const ui = { shown: [] as string[], open: null as string | null };
    const face: ContextUi = {
      show: (kind, title) => {
        ui.shown.push(`${kind}:${title}`);
        ui.open = title;
      },
      hide: () => (ui.open = null),
      refresh: () => undefined,
    };
    const w = new ContextWatch(v, face, () => new FakeRecolorWorker() as unknown as Worker, () => Promise.reject(new Error('화면 손질 없음')));
    const scene = { name: 's', units: 'mm', meshes: [], lines: [] } as unknown as Scene3d;
    const held = (id: string): HeldTexture =>
      ({ id, blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), info: { id, material: id, folder: id, path: `${id}.png`, tile: [1, 1], alphaPossible: false, colorize: { type: 'shift', color: [1, 2, 3] } } }) as unknown as HeldTexture;
    const result = (...ids: string[]): RecolorResult => ({ textures: ids.map((id) => ({ id, bitmap: { width: 2, height: 2, close() {} } as unknown as ImageBitmap, width: 2, height: 2 })), ms: 3 });
    v.scene = scene;
    w.setSource({ scene, textures: [held('t1'), held('t2')], textureLimit: 1024 });
    // 첫 차례: 잃었다 되찾음 → 손질 워커 → 결과를 주는 중(첫 무늬를 코어가 푸는 사이 — 붙잡음)
    v.lose();
    v.restore(['t1', 't2']);
    v.holdNext = 1;
    FakeRecolorWorker.all[0]!.emit({ id: 1, type: 'recolored', result: result('t1', 't2') });
    await micro();
    expect(v.held, '첫 차례 결과를 주는 중').toHaveLength(1);
    // 주는 사이 또 잃었다 되찾음(휴대폰을 뒤로 보냈다 돌아옴): 새 차례가 손질 워커를 새로 띄운다
    v.lose();
    v.restore(['t1', 't2']);
    expect(FakeRecolorWorker.all, '새 차례 손질 워커').toHaveLength(2);
    // 앞 차례 첫 무늬는 잃은 동안이라 코어가 받지 않았다 — 앞 차례는 둘째 무늬를 주고 끝난다
    v.held.shift()!(false);
    await micro();
    expect.soft(ui.shown.filter((s) => s.startsWith('warn:')), '앞 차례가 끝나도 새 차례가 도는 동안 「평균색」 경고 없음').toEqual([]);
    // 새 차례가 다 준다
    FakeRecolorWorker.all[1]!.emit({ id: 1, type: 'recolored', result: result('t1', 't2') });
    await micro();
    expect.soft([v.restoreNeed, w.state, ui.open, ui.shown.filter((s) => s === `warn:${RESTORE_FAIL_TITLE}`)], '다 줌 — 안내를 거두고 「평균색」 경고 없음').toEqual([null, 'ok', null, []]);
    w.dispose();
  });
});
