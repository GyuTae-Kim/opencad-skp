// @vitest-environment jsdom
/**
 * 245차: 입력 오류 알림(WCAG 3.3.1 Error Identification·3.3.3 Error Suggestion — 다섯 언어 화면).
 * 받을 수 없는 값을 넣으면 (가) 오류가 글로 알려지고(색·모양만이 아니라), (나) 그 칸에 이어지며(aria-invalid·aria-describedby), (다) 고칠 길을 알면 제안한다(받는 꼴).
 * 조용히 가장 가까운 허용 값으로 맞추고 그 값이 칸에 보이면 오류가 아니다. 3D 보기 캔버스 키 입력(가상 커서)은 값 칸이 아니라 셈 밖.
 * (1) src에서 값을 받는 칸(input·textarea·select를 만드는 자리)은 모두 감사 표(.runtime/r245/progress.md — 아래 ROWS·FIELDS)의 한 줄이다. 새 칸은 표에 판정을 더한 뒤.
 * (2) 오류 글을 내는 칸 가운데 칸에 이을 수 있는 것은 측정값 칸(vcb.ts) 하나(파일 칸은 숨은 칸이라 알림 상자가 열기 동작의 답 — 228·229차). 측정값 칸을 번역층과 함께 붙이고
 *     언어마다(공용 언어 메뉴) 못 읽는 글을 쳐(input) Enter(requestSubmit — 칸에서 Enter와 같은 폼 넣기)로 넣어 (가)(나)(다)를 본다 — (다)는 말풍선이 든 예시를
 *     그 언어 화면에서 쳐 넣어 모두 들어가는지(독일어는 소수 쉼표 — 236차: 측정값 칸 읽기만 화면 언어를 따름).
 * 245차 고친 것: 못 읽은 길이·각도 알림이 받는 꼴을 말하지 않았다(3.3.3) → 꼴 예시를 든 글. 넣지 못한 까닭(커서 방향 — 칸 글이 아니라 상태) 뒤 고치지 않고 넣어 들어가거나
 *     친 것 없이 Enter한 뒤 떠나 칸이 지금 값으로 돌아가도 말풍선·aria-invalid가 남아, 맞는 지금 값을 잘못된 값으로 읽었다(3.3.1) → 넣음·지금 값으로 돌아간 떠남에 거둔다
 *     (못 읽는 글이 칸에 남은 채 떠나면 그 글이 보이는 동안 오류도 남긴다).
 * 기다림은 조건과 마감 시간(공용 규칙 13번 — 번역층은 DOM이 잇달아 조용할 때까지).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { installLocalization, uiText } from '../../src/app/i18n';
import { Vcb, type VcbKind } from '../../src/app/vcb';

const CODES = ['ko', 'en', 'ja', 'zh-CN', 'de'] as const;
type Code = (typeof CODES)[number];

// ───────────────────────── (1) 값 칸 감사 표 ─────────────────────────

/** 표 줄 → 칸·받을 수 없는 값 처리·판정(.runtime/r245/progress.md 표) */
const ROWS: Record<number, { what: string; handling: string; verdict: string }> = {
  1: { what: '측정값 칸(줄자 길이·각도기 각도)', handling: '오류 글(말풍선 role=status)', verdict: '(가)(나)(다) 지킴 — 245차 고침(꼴 예시·넣음과 떠남에 거둠)' },
  2: { what: '구성 찾기 칸', handling: '받을 수 없는 값 없음(0개는 결과 글 — aria-live)', verdict: '셈 밖' },
  3: { what: '단면 위치 막대(range 0~1000)', handling: '브라우저가 범위 안 값만(맞출 값 없음 — aria-valuetext)', verdict: '셈 밖' },
  4: { what: '시야각 막대(range 10~120)', handling: '브라우저가 범위 안 값만(setFov도 같은 한도)', verdict: '셈 밖' },
  5: { what: '파일 칸(숨김 — 열기 버튼이 엶)', handling: '오류 글(알림 상자 role=alert — 크기 한도·SKP 아님·옛 판)', verdict: '(가)(다) 지킴, (나) 이을 칸 없음 — 둠' },
  6: { what: '그림 저장 크기(radio)', handling: '받을 수 없는 값 없음(고르기)', verdict: '셈 밖' },
  7: { what: '그림 저장 체크(배경 투명·글 넣기)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  8: { what: '보이기 체크(보기 켜기·태그·태그 폴더·윤곽 줄·나무 줄·찾은 줄)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  9: { what: '긴 값 칸(textarea readonly)', handling: '읽기만', verdict: '셈 밖' },
  10: { what: '복사 칸(화면 밖 임시 textarea)', handling: '사용자 칸 아님', verdict: '셈 밖' },
  // 유입 ④-1: 처음 화면 「주소로 열기」 창 — 받지 않는 주소면 칸 아래 까닭 글(시작 주소 ?open=과 같은 글)을 칸에 잇는다
  11: {
    what: '파일 주소 칸(「주소로 열기」 창 type=url)',
    handling: '오류 글(칸 아래 role=alert — 빈 값·읽지 못하는 주소·http·https 밖·다른 사이트 http·사용자 이름·암호가 든 주소)',
    verdict: '(가)(나)(다) 지킴 — 까닭 글이 고칠 길(https 주소만 등)을 말하고 aria-invalid·aria-describedby로 칸에 잇고, 고쳐 치면 거둠',
  },
  // 559차: 3D 파일 저장 창 — 형식·담을 것(radio), 모서리 선(체크)
  12: { what: '3D 파일 저장 형식·담을 것(radio)', handling: '받을 수 없는 값 없음(고르기 — 고른 것이 없으면 상태 줄 글)', verdict: '셈 밖' },
  13: { what: '3D 파일 저장 모서리 선(체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  // 560차: 켜진 단면이 있을 때만 보이는 칸
  14: { what: '3D 파일 저장 단면으로 자른 모양(체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  // 561차: 견줄 SKP 고르기, 견주기 탭의 보일 것, 그림 저장 창의 축척·종이
  15: { what: '견줄 SKP 칸(숨김 — 「앞 판과 견주기…」 단추가 엶)', handling: '오류 글(견주기 탭의 상태 줄 role=alert — SKP 아님·옛 판·빈 파일)', verdict: '(가)(다) 지킴, (나) 이을 칸 없음 — 둠' },
  16: { what: '견주기 탭 보일 것(더해진 것·빠진 것·바뀐 것 체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  17: { what: '그림 저장 축척·종이(select)', handling: '받을 수 없는 값 없음(고르기 — 고를 수 없는 보기면 막고 까닭 글)', verdict: '셈 밖' },
  18: { what: '그림 저장 축척 직접 넣기', handling: '오류 글(칸 바로 아래 aria-live — 읽지 못한 글·0)', verdict: '(가)(나)(다) 지킴 — 꼴 예시(1:25)를 말하고 aria-invalid를 달며, 인쇄를 누르면 그 칸으로 초점, 고쳐 치면 거둠' },
  // 563차: 판 부품 탭의 범위·원 바꾸기, 저장 창의 원 바꾸기
  19: { what: '판 부품 탭 담을 것(라디오)·원처럼 그려진 다각형(체크), 3D 파일 저장 창의 같은 체크', handling: '받을 수 없는 값 없음(고르기 — 고른 것이 없으면 상태 줄 role=alert에 까닭)', verdict: '셈 밖' },
  // 565차: 재단 배치
  20: { what: '재단 배치 원판 길이·폭·톱날 폭·가장자리 여유, 남은 토막 길이·폭·장수(569차)', handling: '오류 글(칸 묶음 바로 아래 role=alert — 읽지 못한 글·0·음수·남는 자리가 없는 여유·정수가 아닌 장수)', verdict: '(가)(나)(다) 지킴 — 받는 값을 말하고 aria-invalid·aria-describedby로 칸에 잇고 그 칸으로 초점, 고쳐 치면 거둠' },
  21: { what: '재단 배치 90° 돌려도 됨(체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  // 566차: 묶음마다의 원판 — 길이·폭은 20번과 같은 칸(접혀 있으면 펴고 그 칸으로), 돌리기는 고르기
  // 568차: 부품마다의 돌리기도 같은 고르기
  22: { what: '재단 배치 묶음의 90° 돌리기·부품의 90° 돌리기(select)', handling: '받을 수 없는 값 없음(고르기)', verdict: '셈 밖' },
  // 571차: 이름표 인쇄
  23: { what: '이름표 인쇄 비울 칸·칸 수·너비·높이·사이', handling: '오류 글(칸 묶음 바로 아래 role=alert — 읽지 못한 글·0·종이를 넘는 크기·정수가 아닌 칸 수)', verdict: '(가)(나)(다) 지킴 — 받는 값이나 줄일 것을 말하고 aria-invalid·aria-describedby로 칸에 잇고 그 칸으로 초점, 고쳐 치면 거둠' },
  24: { what: '이름표 인쇄 종이(select)', handling: '받을 수 없는 값 없음(고르기)', verdict: '셈 밖' },
  // 574차
  25: { what: '옆면 재질과 엣지 — 엣지로 셀 재질, 변의 일부에만 있는 엣지를 「그 변 모두」로(583차)(체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  // 575차
  26: { what: '엣지로 고른 재질의 테이프 두께', handling: '오류 글(칸 바로 아래 role=alert — 읽지 못한 글·음수)', verdict: '(가)(나)(다) 지킴 — 받는 값을 말하고 aria-invalid·aria-describedby로 칸에 잇고, 치는 대로 보므로 고쳐 치면 거둠. 읽을 수 없는 동안에는 재단 크기를 셈하지 못한 것으로 적음' },
  // 578차
  27: { what: '다시 자를 부품만 앉히기 — 고를 갈래(체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  // 579차
  28: { what: '각재 자르기의 원재 길이·톱날 폭', handling: '오류 글(칸 묶음 바로 아래 role=alert — 읽지 못한 글·0·음수)', verdict: '(가)(나)(다) 지킴 — 받는 값을 말하고 aria-invalid·aria-describedby로 잇는다(bars579)' },
  // 588차
  29: { what: '가공 도면의 부품 번호', handling: '오류 글(칸 묶음 바로 아래 role=alert — 읽지 못한 글·목록에 없는 번호)', verdict: '(가)(나)(다) 지킴 — 꼴 예시(1, 3~5)를 말하고 aria-invalid·aria-describedby로 칸에 잇고 그 칸으로 초점, 고쳐 치면 거둠(draws588)' },
  // 589차
  31: { what: '조립 그림의 부품 번호 보이기(체크), 떨어뜨리기 막대(range 0~100), 종이(select)', handling: '받을 수 없는 값 없음(켬·끔, 브라우저가 범위 안 값만 — aria-valuetext, 고르기)', verdict: '셈 밖' },
  // 590차
  32: { what: '조립 그림의 몇째까지 붙이기(체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  33: { what: '치수 도면의 종이·앞으로 볼 쪽(select), 가려진 선·바로 놓기(체크)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  // 591차
  34: { what: '작업 묶음에 넣을 것·가공이 있는 부품만(체크), 종이·재는 기준(select)', handling: '받을 수 없는 값 없음(고르기, 켬·끔. 하나도 고르지 않으면 까닭을 적고 단추를 끈다)', verdict: '셈 밖' },
  // 592차
  35: { what: '가구 나누기의 가구 번호', handling: '오류 글(목록 바로 위 role=alert — 1~9999의 정수가 아닌 것)', verdict: '(가)(나)(다) 지킴 — 받는 값과 비우면 어떻게 되는지를 말하고 aria-invalid·aria-describedby로 칸에 잇고, 고쳐 치면 거둠(apart589)' },
  36: { what: '작업 묶음에 넣을 가구 번호', handling: '오류 글(칸 묶음 바로 아래 role=alert — 읽지 못한 글·나눈 가구에 없는 번호)', verdict: '(가)(나)(다) 지킴 — 꼴 예시(1, 3~5)를 말하고 aria-invalid·aria-describedby로 칸에 잇고, 고쳐 치면 거둠(apart589)' },
  37: { what: '치수 도면·조립 그림의 가구(select), 작업 묶음의 가구마다 나눠 넣기(체크)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  // 593차
  38: { what: '이름표에 가구 번호와 이름, QR 넣기(체크), 찍는 차례(select)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  // 595차
  39: { what: '이미 자른 개수 고치기 — 번호마다의 개수', handling: '오류 글(접는 묶음의 머리 아래 role=alert — 0 이상의 정수가 아닌 것)', verdict: '(가)(나)(다) 지킴 — 받는 값을 말하고 aria-invalid·aria-describedby로 칸에 잇고, 치는 대로 보므로 고쳐 치면 거둠. 읽을 수 없는 동안에는 앞의 개수로 셈함(redo595)' },
  40: { what: '재료로 쓸 남은 부품(체크)', handling: '받을 수 없는 값 없음(켬·끔). 쓸 장수는 20번의 칸', verdict: '셈 밖' },
  // 596차
  41: { what: '철물로 셀 종류(체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  // 597차
  42: { what: '소품의 조각을 부품 목록에서도 빼기(체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  43: { what: '철물의 조각을 부품 목록에서 빼기(체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  // 598차
  44: { what: '재료비 셈의 통화(select)', handling: '받을 수 없는 값 없음(고르기)', verdict: '셈 밖' },
  45: { what: '재료비 셈의 값, 그 밖의 비용의 이름과 금액', handling: '오류 글(값의 칸들 위 role=alert — 읽지 못한 글 · 음수. 그 줄은 「값 없음」으로 두고 더하지 않는다)', verdict: '지킴' },
  // 599차
  46: { what: '재단 의뢰표의 서식 · 칸마다의 넣을 것 · 줄과 시트와 적는 법 · 볼 시트(select), 머리 글 넣기(체크)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  47: { what: '재단 의뢰표의 글(서식의 이름 · 머리 글 · 줄마다 적을 글 · 업체가 부르는 재질의 이름 · 표시)', handling: '받을 수 없는 값 없음(어떤 글이든 그대로 적는다. 비우면 칸에 보이는 처음 글)', verdict: '셈 밖' },
  // 600차
  48: { what: '업체 견본의 시트 · 머리 줄 · 칸마다의 넣을 것(select), 머리 글이 두 줄(체크)', handling: '고르지 않은 칸이 있으면 「이 칸들로 서식 만들기」가 그 칸에 aria-invalid를 달고 초점을 옮기며, 몇 개가 남았는지는 위의 상태 줄(role=status)이 처음부터 말한다', verdict: '지킴' },
  49: { what: '도면 한 벌의 종이 · 놓을 수 · 그림 · 축척 · 방향(select), 넣을 장면과 목록(체크)', handling: '받을 수 없는 값 없음(고르기, 켬·끔). 하나도 고르지 않으면 까닭 글(role=alert)과 함께 인쇄 단추를 쓰지 못하게 한다', verdict: '셈 밖' },
  50: { what: '도면 한 벌의 글(건명 · 작성자 · 도면 이름)과 축척 직접 넣기', handling: '축척을 읽지 못하면 그 장면의 상태 줄에 쓸 수 있는 꼴(「축척을 1:25처럼 적으세요.」), aria-invalid, 인쇄와 DXF 단추는 쓰지 못함. 다른 글은 어떤 것이든 그대로 적는다', verdict: '지킴' },
  // 601차
  51: { what: '작업장 화면의 이름표의 번호', handling: '오류 글(칸 바로 아래 role=alert — 「부품」 목록에 없는 번호). 이름표에 적힌 「12 (3/4)」 꼴도 앞의 수만 읽는다', verdict: '(가)(나)(다) 지킴 — 까닭 글이 무엇이 없는지 말하고 aria-invalid·aria-describedby로 칸에 잇고, 고쳐 치면 거둠' },
  52: { what: '작업장의 「3D에는 남은 것만 보이기」와 더할 단계의 「엣지를 고른 부품만」(체크)와 3D에서 숨길 단계(select)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  // 602차
  53: { what: '굳은 원판과 원재의 빈 자리에도 새 부품을 앉히기(체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  // 603차
  // 604차
  55: { what: '만들기 전 점검의 문마다의 경첩 쪽 · 종이(select), 볼 것(체크)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  56: { what: '만들기 전 점검의 한계 셋과 문을 여는 각, 쓰는 두께, 처짐과 넘어짐에 쓸 값(618차)', handling: '오류 글(칸 묶음 바로 아래 role=alert — 「0이거나 0보다 큰 길이를 넣으세요.」 · 「0보다 크고 180까지인 각을 넣으세요.」 · 「0보다 큰 두께를 쉼표로 나눠 넣으세요.」)과 aria-invalid. 읽지 못한 동안은 앞의 답을 보이지 않는다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  // 605차
  57: { what: '견적서의 고르는 칸(하나의 값 · 그림 · 부가세 · 끝수 · 견줄 견적 · 종이)과 켜고 끄는 칸, 날짜', handling: '받을 수 없는 값 없음(고르기, 켬·끔. 날짜는 브라우저가 맞는 날만 준다)', verdict: '셈 밖' },
  58: { what: '견적서의 이름과 재질, 품값 · 이윤 · 시간 · 값 · 세율, 더하는 줄', handling: '오류 글(합의 바로 아래 role=alert — 「값을 읽지 못했습니다. 0이거나 0보다 큰 수를 넣으세요.」)과 aria-invalid. 고칠 때까지 인쇄하지 않는다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  // 606차
  60: { what: '포장과 출고의 싸는 법과 켜고 끄는 칸(가구마다 달리 · 따로 쌀 것)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  61: { what: '포장과 출고의 무게와 크기의 한계, 재질의 밀도', handling: '오류 글(한계 칸의 바로 아래 role=alert — 「무게는 0보다 큰 수로 넣으세요.」 등)과 aria-invalid. 친 글은 남겨 둔다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  // 608차
  64: { what: '설치도의 드나드는 문의 폭과 높이', handling: '오류 글(칸들의 바로 아래 role=alert — 「문의 크기는 0보다 큰 길이로 넣으세요.」)과 aria-invalid. 친 글은 남겨 둔다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  65: { what: '설치도의 종이와 무엇으로 볼지(벽 · 놓을 것 · 보지 않음)', handling: '받을 수 없는 값 없음(고르기)', verdict: '셈 밖' },
  // 609차
  66: { what: '여러 현장의 이름, 급함(체크), 앉히는 법 · 종이 · 같은 판인지(select)', handling: '받을 수 없는 값 없음(이름은 비우면 파일의 이름)', verdict: '셈 밖' },
  67: { what: '여러 현장의 벌 수', handling: '오류 글(묶음의 위 role=alert — 「벌 수는 1 이상의 정수로 넣으세요.」)을 내고 그 칸으로 초점을 돌려준다. 앞의 수로 되돌린다', verdict: '(가)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  68: { what: '여러 현장의 원판 값', handling: '오류 글(값의 칸들 아래 role=alert — 읽지 못한 글 · 음수)과 aria-invalid. 친 글은 남겨 두고 더하지 않는다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  // 610차
  69: { what: '발주 목록의 글과 값(현장의 이름 · 사는 곳 · 품번 · 재료의 이름 · 롤의 길이 · 여유 · 봉의 개수 · 값 · 세어 본 수), 산 수와 들고난 수, 재료 더하기', handling: '오류 글(묶음의 위 role=alert — 「1 이상의 정수를 넣으세요.」 등)과 aria-invalid · aria-describedby. 친 글은 남겨 두고 적지 않는다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  70: { what: '발주 목록의 몫 잡기 · 값도 적기 · 남은 토막(체크), 장부의 재료 · 종이 · 들고난 까닭 · 갈래(select), 받을 날(브라우저의 달력)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  // 611차
  71: { what: '무늬를 이을 묶음의 결 · 잇는 법 · 늘어놓는 법(select)', handling: '받을 수 없는 값 없음(고르기)', verdict: '셈 밖' },
  72: { what: '무늬를 이을 묶음의 문짝 사이와 더할 부품 번호', handling: '오류 글(그 묶음의 role=alert — 「사이는 0이거나 0보다 큰 길이로 넣으세요.」, 「5번: 이미 이 묶음에 있습니다.」 등)과 aria-invalid · aria-describedby. 친 글은 남겨 두고 그 칸으로 초점을 돌려준다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  // 612차
  73: { what: '원판을 켜는 차례의 조기대의 가장 먼 자리 · 톱의 가장 긴 켜기 · 겹쳐 켤 장수', handling: '오류 글(칸 묶음 바로 아래 role=alert — 「0보다 큰 길이를 넣으세요. 비우면 한계가 없습니다.」 · 「1부터 20까지의 정수를 넣으세요. …」)과 aria-invalid · aria-describedby. 친 글은 남겨 두고 그 칸으로 초점을 돌려준다. 앞의 값으로 셈한 차례는 그대로다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  74: { what: '남는 토막도 걷기 · 차례 적기(체크), 먼저 켤 쪽(select)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  // 613차
  75: { what: '철물 구멍의 틀의 지름 · 깊이 · 자리', handling: '오류 글(묶음 맨 위 role=alert — 「지름은 0보다 큰 길이로, 다른 칸은 길이로 넣으세요.」)과 aria-invalid · aria-describedby. 친 글은 남겨 두고 그 칸으로 초점을 돌려준다. 앞의 값으로 견준 답은 그대로다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  76: { what: '틀의 이름(비우면 앞의 이름으로 돌아간다), 본보기의 부품 · 기준 변 · 짝 · 철물(select), 좌우가 따로 있음 · 늘어선 줄과 굳은 원판의 남는 토막(체크)', handling: '받을 수 없는 값 없음(글 그대로, 고르기, 켬·끔)', verdict: '셈 밖' },
  // 614차
  77: { what: '새 폭 · 높이 · 깊이, 칸마다의 새 너비, 집마다의 표의 칸', handling: '크기와 너비는 오류 글(묶음 맨 위 role=alert — 「0보다 큰 길이를 넣으세요. 비우면 그대로 둡니다.」)과 aria-invalid · aria-describedby. 친 글은 남겨 두고 그 칸으로 초점을 돌려준다. 표의 칸은 지을 때 그 줄 아래에 까닭을 적고 그 줄만 건너뛴다(이름은 글 그대로)', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  78: { what: '크기를 바꿀 가구 · 나누는 법 · 늘릴 부품 · 구멍과 홈이 지킬 자리(select), 새 모양을 겹쳐 보기와 얹은 선반을 가까운 구멍에 맞추기(체크)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  // 615차
  79: { what: '값을 넣지 않은 재료의 값, 안에서 고객이 낼 금액', handling: '오류 글(묶음의 role=alert — 「값을 읽지 못했습니다. 0이거나 0보다 큰 수를 넣으세요.」, 소수점의 꼴이 다르면 그 까닭)과 aria-invalid · aria-describedby. 친 글은 남겨 두고 그 칸으로 초점을 돌려준다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  80: { what: '안의 이름 · 재질의 이름 · 제안서의 제목과 소개 글 · 고객이 볼 재질의 이름, 색, 고르는 칸들, 넣을 안과 넣을 것(체크)', handling: '받을 수 없는 값 없음(글 그대로, 고르기, 켬·끔). 빈 이름이나 이미 있는 이름으로 재질을 더하려 하면 오류 글(〃)로 까닭과 할 일을 말한다', verdict: '셈 밖' },
  // 616차
  81: { what: '넣은 그림이 덮는 폭과 높이', handling: '못 받은 값(글 · 0 · 음수)은 aria-invalid와 묶음의 오류 글(79번과 같은 칸)에 aria-describedby. 친 글은 남겨 두고 그 칸으로 초점을 돌려준다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  82: { what: '현장에서 잰 길이들과 필러의 폭 · 구멍의 여유 · 걸레받이가 들어간 깊이', handling: '오류 글(role=alert — 「길이를 읽지 못했습니다. 재지 않았으면 비워 두세요.」)과 aria-invalid · aria-describedby. 친 글은 남겨 두고 그 칸으로 초점을 돌려준다. 비운 칸은 재지 않은 것으로 보고 무엇을 모르는지 답에 적는다', verdict: '(가)(나)(다) 지킴 — 까닭과 할 일을 글로' },
  // 617차
  84: { what: '벽의 폭과 천장, 필러 · 상판 · 걸레받이의 길이, 기둥과 창, 옆 벽의 것과 귀의 필러의 폭(618차), 줄마다의 정한 폭과 자리, 보관할 장의 한계', handling: '오류 글(role=alert — 「길이를 읽지 못했습니다. 0보다 큰 길이를 넣으세요.」)과 aria-invalid · aria-describedby. 친 글은 남겨 둔다. 비워도 되는 칸은 비우면 보관한 크기거나 보지 않는다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  85: { what: '보관할 가구 · 장 · 재질 · 기억한 벽(select), 장의 이름, 더할 판(체크), 나누는 법(radio)', handling: '받을 수 없는 값 없음(고르기, 글 그대로, 켬·끔). 이름 없이 보관하거나 가장 크게가 가장 작게보다 작으면 오류 글(〃)로 까닭을 말하고 그 칸으로 초점', verdict: '셈 밖' },
  // 618차
  86: { what: '만들기 전 점검의 재질마다의 탄성 계수와 밀도, 판마다 따로 넣는 무게와 한 자리에 몰린 무게, 그 자리(619차)', handling: '오류 글(role=alert — 「0보다 큰 수를 넣으세요.」 · 「0이거나 0보다 큰 수를 넣으세요.」)과 aria-invalid. 친 글은 남겨 두고 앞의 값으로 셈한 답을 그대로 둔다. 비우면 그 셈을 하지 않는다', verdict: '(가)(나)(다) 지킴 — 까닭과 쓸 수 있는 값을 글로' },
  // 619차
  87: { what: '작업장에 더할 단계의 이름', handling: '오류 글(role=alert — 이름이 비었거나 같은 이름이 있음)과 aria-invalid, 그 칸으로 초점. 친 글은 남는다', verdict: '(가)(나)(다) 지킴 — 까닭 글이 무엇을 고칠지 말한다' },
  // 620차: 공정 시간과 납기
  88: { what: '공정 하나에 드는 시간 · 준비 · 자리와 사람의 수 · 요일과 날짜마다의 시간 · 실제로 걸린 시간', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0이거나 0보다 큰 수를 넣으세요.」 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 답도 그대로다', verdict: '(가)(나)(다) 지킴 — 까닭 글이 받는 수의 범위를 말한다' },
  89: { what: '약속한 날 · 재료가 들어오는 날 · 시작하는 날 · 날짜마다의 처음과 마지막 날(date), 일을 시작하는 시각(time), 하는 공정 · 걸린 만큼 늘리기(체크), 볼 날과 현장의 차례(select)', handling: '받을 수 없는 값 없음(브라우저의 달력과 고르기, 켬·끔. 비우면 정하지 않은 것이다)', verdict: '셈 밖' },
  // 621차: 다시 만들기
  90: { what: '다시 살 철물의 수', handling: '오류 글(role=alert — 「다시 살 수는 1부터 9999까지 넣으세요.」)과 그 칸으로 초점. 친 글은 남는다', verdict: '(가)(나)(다) 지킴 — 까닭 글이 받는 수의 범위를 말한다' },
  // 622차: 칠하기와 사이에 끼울 공정
  92: { what: '도료의 횟수 · 칠하는 넓이 · 버리는 몫 · 통의 크기, 늘어놓을 자리', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.」 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 답을 둔다', verdict: '(가)(나)(다) 지킴 — 까닭 글이 받는 수의 범위를 말한다' },
  93: { what: '도료와 끼울 공정의 이름, 칠할 재질 · 면 · 붙는 데도 칠하기 · 끼울 공정을 함 · 고른 부품만(체크), 칠할 가구 · 부품마다 고치기 · 어디에 끼우나(select)', handling: '받을 수 없는 값 없음(글 그대로 — 끼울 공정의 이름을 비우면 앞의 이름, 고르기, 켬·끔)', verdict: '셈 밖' },
  // 623차: 문의 경첩과 쇼바
  94: { what: '경첩의 표 · 쇼바의 표 · 자리의 한계 · 재질과 철물의 무게 · 따로 붙는 무게 · 다는 수', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.」 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 답을 둔다', verdict: '(가)(나)(다) 지킴 — 까닭 글이 받는 수의 범위를 말한다' },
  95: { what: '붙여넣을 표(textarea), 쇼바의 이름, 쇼바의 값에 쓰는 높이 · 이 문의 쇼바(select), 손잡이의 무게를 두 번 세기(체크)', handling: '읽지 못한 줄은 칸에 남기고 몇 줄인지 말한다(role=status). 나머지는 받을 수 없는 값 없음', verdict: '셈 밖' },
  // 624차: 라우터 프로그램
  96: { what: '공구의 값, 잰 두께, 안전 높이, 받침판에 들어가는 깊이, 옆으로 옮기는 폭, 다리와 겹의 크기', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.」 · 0도 되는 칸 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 값을 둔다. 비운 칸은 무엇이 비었는지 답의 자리에 말한다', verdict: '(가)(나)(다) 지킴 — 까닭 글이 받는 수의 범위를 말한다' },
  97: { what: '일마다의 공구, 원점과 축, 남길 것, 귀와 깎는 쪽, 프로그램의 꼴(select), % 적기 · 짧은 줄로 적기(체크)', handling: '받을 수 없는 값 없음. 고르지 않은 것은 무엇을 고를지 답의 자리에 말한다', verdict: '셈 밖' },
  // 625차: 콘센트와 전선 구멍, 서랍과 레일
  98: { what: '구멍의 크기와 두 끝에서의 거리, 귀의 반지름', handling: '오류 글(role=alert — 「길이를 읽지 못했습니다.」)과 aria-invalid. 친 글은 남고 앞의 값을 둔다. 비운 칸은 무엇이 비었는지 구멍마다의 글에 말한다', verdict: '(가)(나)(다) 지킴 — 까닭 글과 구멍마다의 글이 무엇을 넣을지 말한다' },
  99: { what: '낼 판, 모양, 재는 끝(select), 같은 판 모두에(체크)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  100: { what: '레일의 표, 봐주는 폭과 처짐, 물건의 밀도와 무게, 재질의 값', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.」 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 답을 둔다', verdict: '(가)(나)(다) 지킴 — 까닭 글이 받는 수의 범위를 말한다' },
  101: { what: '붙여넣을 표(textarea), 레일의 이름, 틈을 재는 데 · 쓸 레일(select), 제 무게도 들어 있음(체크)', handling: '읽지 못한 줄은 칸에 남기고 몇 줄인지 말한다(role=status). 나머지는 받을 수 없는 값 없음', verdict: '셈 밖' },
  // 626차: 가구마다 확인
  102: { what: '인쇄에 낱낱의 말도 넣기(체크)', handling: '받을 수 없는 값 없음(켬·끔)', verdict: '셈 밖' },
  // 627차: 상판을 나누고 잇기, 철물 목록의 나무 조각
  103: { what: '원판의 크기, 톱날과 여유, 이음의 한도, 토막의 길이와 무게, 이음의 자리', handling: '오류 글(role=alert — 「수를 읽지 못했거나 한도를 벗어납니다.」)과 aria-invalid. 친 글은 남고 앞의 값을 둔다. 앞 변을 벗어난 자리는 그렇다고 말한다', verdict: '(가)(나)(다) 지킴 — 까닭 글이 무엇이 틀렸는지 말하고 칸의 이름에 단위가 있다' },
  104: { what: '결의 쪽, 귀를 맞대는 법, 이음의 자리, 그래도 나눌 판(select), 이 상판을 나눔 · 나무 조각(체크)', handling: '받을 수 없는 값 없음(고르기, 켬·끔)', verdict: '셈 밖' },
  // 630차: 가전이 들어갈 자리
  105: { what: '가전의 몸과 자리의 크기, 띄울 거리, 문의 두께와 각, 바람 구멍의 넓이, 무게', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.」 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 값을 둔다. 비우면 보지 않은 것이 된다', verdict: '(가)' },
  106: { what: '가전의 이름, 문을 여는 쪽 · 콘센트를 둘 데 · 넣을 가전 · 칸(select)', handling: '받을 수 없는 값 없음(글 그대로 — 같은 이름이면 번호를 붙인다, 고르기)', verdict: '셈 밖' },
  // 631차: 벽에 다는 장의 고정
  107: { what: '하나가 견디는 무게와 힘, 간격과 거리, 여유의 배수, 속에 넣을 무게, 각재의 자리와 간격, 폭', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.」 · 받는 범위 · 각재의 자리는 넣는 보기까지)과 aria-invalid. 친 글은 남고 앞의 값을 둔다. 비우면 셈하지 않은 것이 된다', verdict: '(가)' },
  108: { what: '고정의 이름, 고정하는 법 · 고정이 물리는 데 · 무게를 넣는 법(select), 거는 장인가 · 묶어 다는가(체크)', handling: '받을 수 없는 값 없음(글 그대로 — 같은 이름이면 번호를 붙인다, 고르기, 켬/끔)', verdict: '셈 밖' },
  // 632차: 가구 속의 조명
  109: { what: '프로파일과 띠, 안정기의 크기 · 용량 · 전압, 남길 살과 구멍의 지름, 조명과 안정기의 자리', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.」 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 값을 둔다. 비우면 셈하지 않은 것이 되고 무엇이 비었는지 답이 말한다', verdict: '(가)' },
  110: { what: '물건의 이름, 가구와 판 · 면 · 재는 끝 · 물건 · 안정기(select), 같은 판 모두 · 판을 뚫고 나감 · 토막마다 달기 · 돌려 놓기(체크)', handling: '받을 수 없는 값 없음(글 그대로 — 같은 이름이면 번호를 붙인다, 고르기, 켬/끔)', verdict: '셈 밖' },
  // 633차: 위에서 놓는 인덕션과 개수대
  111: { what: '본체와 구멍, 테두리의 크기, 상판 끝까지 · 밑에 · 둘레에 띄울 거리, 배수구와 전선의 자리, 놓을 자리', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.」 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 값을 둔다. 비우면 보지 않은 것이 되고 무엇이 비었는지 답이 말한다', verdict: '(가)' },
  112: { what: '기구의 이름, 갈래와 밑의 장 · 상판 · 맞추는 법 · 재는 끝(select), 가로대와 윗판을 파내기(체크)', handling: '받을 수 없는 값 없음(글 그대로 — 같은 이름이면 번호를 붙인다, 고르기, 켬/끔)', verdict: '셈 밖' },
  // 634차: 이어진 장의 폭 나누기
  113: { what: '장과 필러, 빈 자리의 새 폭과 가장 좁은 · 넓은 폭, 줄의 새 길이', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.」 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 값을 둔다. 못 읽은 칸이 있으면 짓지 않는다. 비우면 그대로 두는 것(새 폭)이나 견주지 않는 것(좁은 · 넓은 폭)이 되고 무엇을 견주지 않았는지 답이 말한다', verdict: '(가)' },
  114: { what: '어느 줄 · 그대로 둘 끝 · 나누는 법(select), 남는 것을 나눔 · 다른 줄도 함께 · 철물을 새 길이로 · 그 자리에 둔다(체크)', handling: '받을 수 없는 값 없음(고르기, 켬/끔)', verdict: '셈 밖' },
  // 635차: SketchUp으로 되돌리기
  115: { what: '모두 · 달라진 가구만(고르기), 이름을 규격에 맞추기(체크)', handling: '받을 수 없는 값 없음(고르기, 켬/끔)', verdict: '셈 밖' },
  // 636차: 앞판의 줄과 틈 맞추기
  116: { what: '맞출 틈, 맞추려던 것으로 볼 만큼, 덮는 폭과 컵의 거리의 하한', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.」 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 값을 둔다. 못 읽은 칸이 있으면 짓지 않는다. 비우면 지금 틈을 두거나(틈) 견주지 않고(하한) 그렇다고 답이 말한다', verdict: '(가)' },
  117: { what: '어느 벽 · 줄을 맞출 장(select), 가로 줄 · 세로 줄 · 앞판만 다시 켠다 · 줄마다 맞춘다(체크)', handling: '받을 수 없는 값 없음(고르기, 켬/끔)', verdict: '셈 밖' },
  // 638차: 장 안의 선반 · 서랍 · 칸막이
  120: { what: '선반의 높이, 왼쪽 칸의 폭, 이보다 낮은 칸은 말하기, 앞판의 높이와 틈(639차), 통의 높이(640차)', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0이나 0보다 큰 수를 넣으세요.」 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 값을 둔다. 못 읽은 칸이 있으면 짓지 않는다. 비우면 처음 값이다', verdict: '지킴' },
  121: { what: '어느 가구, 본보기로 쓸 선반과 서랍, 더할 자리(select), 통만 줄 구멍에 맞추기(체크 — 639차), 위쪽 구멍이 위 끝을 따라가기(체크 — 640차), 몇 단으로(select — 640차)', handling: '받을 수 없는 값 없음(고르기, 켬/끔)', verdict: '셈 밖' },
  // 637차: 짠 문의 홈과 장부
  118: { what: '홈의 깊이, 여유, 홈의 폭에 더할 여유, 장부의 길이와 어깨, 견줄 값 다섯', handling: '오류 글(role=alert — 「값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.」 · 받는 범위)과 aria-invalid. 친 글은 남고 앞의 값을 둔다. 못 읽은 칸이 있으면 짓지 않는다. 비우면 짓지 않거나(홈의 깊이 · 여유) 보지 않고(견줄 값) 그렇다고 답이 말한다', verdict: '(가)' },
  119: { what: '어느 벽 · 칸에 든 것(select), 홈과 장부를 넣는다(체크)', handling: '받을 수 없는 값 없음(고르기, 켬/끔)', verdict: '셈 밖' },
  91: { what: '다시 만든 날(date), 짝까지 함께 · 다시 살 철물(체크)', handling: '받을 수 없는 값 없음(브라우저의 달력, 켬·끔. 날을 비우면 오늘)', verdict: '셈 밖' },
  83: { what: '맞출 벽 · 기억한 벽 · 놓는 자리 · 필러의 판 · 무엇 · 어느 벽(select), 잰 벽의 이름, 더할 필러(체크)', handling: '받을 수 없는 값 없음(고르기, 글 그대로, 켬·끔). 이름 없이 기억하려 하면 상태 글로 「잰 벽의 이름을 먼저 넣으세요.」와 그 칸으로 초점', verdict: '셈 밖' },
  // 607차
  62: { what: '포장과 출고의 현장이나 고객의 이름', handling: '적은 그대로 받는다', verdict: '셈 밖' },
  63: { what: '포장과 출고의 부품 옮기기(옮길 묶음 · 부품 · 개수 · 놓을 묶음)', handling: '받을 수 없는 값 없음(고르기)', verdict: '셈 밖' },
  59: { what: '견적서의 연락처와 조건(여러 줄 글)', handling: '적은 그대로 받는다', verdict: '셈 밖' },
  54: { what: '조립 설명서의 설명할 가구 · 종이(select)', handling: '받을 수 없는 값 없음(고르기)', verdict: '셈 밖' },
  30: { what: '가공 도면의 종이·재는 기준(select), 가공이 있는 부품만(체크)', handling: '받을 수 없는 값 없음(고르기)', verdict: '셈 밖' },
};
/** 파일(src 기준) → 만드는 자리의 원문 차례대로 [칸 꼴(input type·textarea), 표 줄] */
const FIELDS: Record<string, [kind: string, row: number][]> = {
  'app/app.ts': [['range', 3], ['range', 4], ['file', 5]],
  'app/attrview.ts': [['textarea', 9]],
  'app/barview.ts': [['checkbox', 53], ['text', 28]],
  'app/clipboard.ts': [['textarea', 10]],
  'app/compareview.ts': [['checkbox', 16]],
  'app/apartview.ts': [['checkbox', 31], ['checkbox', 32], ['range', 31], ['select', 37], ['select', 31]],
  'app/furnview.ts': [['text', 35]],
  'app/sizeview.ts': [['select', 33], ['select', 33], ['select', 37], ['checkbox', 33], ['checkbox', 33]],
  'app/packview.ts': [['checkbox', 34], ['checkbox', 34], ['select', 34], ['select', 34], ['checkbox', 37], ['text', 36]],
  'app/drawview.ts': [['text', 29], ['select', 30], ['checkbox', 30]],
  'app/edgeview.ts': [['text', 26], ['checkbox', 25], ['checkbox', 25]],
  'app/exporter.ts': [['radio', 6], ['checkbox', 7]],
  'app/exportmesh.ts': [['radio', 12], ['checkbox', 13], ['checkbox', 19], ['checkbox', 14]],
  'app/platesview.ts': [['radio', 19], ['checkbox', 19]],
  'app/printscale.ts': [['select', 17], ['text', 18], ['select', 17]],
  'app/infotab.ts': [['file', 15], ['checkbox', 8], ['search', 2], ['checkbox', 8], ['checkbox', 8]],
  // 619차 +1: QR 넣기(체크)
  'app/labelview.ts': [['text', 23], ['select', 24], ['checkbox', 38], ['select', 38], ['checkbox', 38]],
  'app/nestview.ts': [['text', 73], ['checkbox', 74], ['select', 74], ['text', 20], ['checkbox', 21], ['checkbox', 53], ['checkbox', 76], ['select', 22], ['select', 22]],
  'app/openurl.ts': [['url', 11]],
  'app/recut.ts': [['checkbox', 27], ['text', 39]],
  'app/spares.ts': [['checkbox', 40]],
  'app/costview.ts': [['select', 44], ['text', 45]],
  'app/installview.ts': [['text', 64], ['select', 65], ['select', 65]],
  'app/poolview.ts': [['select', 66], ['select', 66], ['select', 66], ['text', 66], ['text', 67], ['checkbox', 66], ['select', 66], ['text', 68]],
  'app/matchview.ts': [['select', 71], ['text', 72], ['text', 72]],
  'app/setsview.ts': [['checkbox', 76], ['select', 76], ['text', 76], ['text', 75]],
  'app/resizeview.ts': [['text', 77], ['select', 78], ['select', 78], ['checkbox', 78], ['checkbox', 78]],
  'app/finishview.ts': [['select', 80], ['text', 80], ['text', 80], ['color', 80], ['color', 80], ['text', 81], ['text', 79], ['text', 79]],
  'app/fitview.ts': [['select', 83], ['text', 82], ['text', 83], ['checkbox', 83], ['checkbox', 83]],
  // 618차 +1: 줄마다의 좌우 뒤집기(체크)
  'app/runview.ts': [['select', 85], ['text', 85], ['text', 84], ['checkbox', 85], ['select', 85], ['checkbox', 85], ['radio', 85]],
  'app/proposalview.ts': [['text', 80], ['textarea', 80], ['checkbox', 80], ['select', 80], ['text', 80]],
  'app/stockview.ts': [['text', 69], ['text', 69], ['checkbox', 70], ['select', 70], ['date', 70], ['select', 70], ['checkbox', 70], ['select', 70], ['select', 70], ['text', 69], ['checkbox', 70]],
  'app/loadview.ts': [['text', 61], ['text', 62], ['select', 63], ['checkbox', 60], ['select', 60]],
  'app/paintview.ts': [['checkbox', 93], ['text', 92], ['select', 93], ['select', 93], ['text', 93]],
  'app/hingeview.ts': [['text', 94], ['textarea', 95], ['text', 95], ['select', 95], ['checkbox', 95], ['select', 95]],
  'app/routeview.ts': [['text', 96], ['select', 97], ['checkbox', 97]],
  'app/topview.ts': [['select', 104], ['text', 103], ['checkbox', 104], ['select', 104]],
  'app/holeview.ts': [['select', 99], ['text', 98], ['checkbox', 99]],
  'app/surveyview.ts': [['checkbox', 102]],
  'app/hangview.ts': [['text', 107], ['select', 108], ['text', 108], ['text', 107], ['checkbox', 108], ['checkbox', 108]],
  'app/lightview.ts': [['text', 109], ['select', 110], ['checkbox', 110], ['text', 110]],
  'app/dropview.ts': [['text', 111], ['select', 112], ['text', 112], ['checkbox', 112]],
  'app/rowview.ts': [['text', 113], ['select', 114], ['checkbox', 114]],
  'app/frontview.ts': [['text', 116], ['select', 117], ['checkbox', 117]],
  'app/insideview.ts': [['checkbox', 121], ['checkbox', 121], ['text', 120], ['select', 121]],
  'app/doorview.ts': [['text', 118], ['select', 119], ['checkbox', 119]],
  'app/backview.ts': [['radio', 115], ['checkbox', 115], ['checkbox', 115]],
  'app/nicheview.ts': [['text', 105], ['select', 106], ['text', 106]],
  'app/railview.ts': [['text', 100], ['select', 101], ['text', 101], ['checkbox', 101], ['textarea', 101]],
  'app/leadview.ts': [['select', 89], ['text', 88], ['date', 89], ['checkbox', 89], ['text', 93], ['select', 93], ['checkbox', 93], ['date', 89], ['checkbox', 89], ['time', 89], ['select', 89]],
  'app/remakeview.ts': [['date', 91], ['checkbox', 91], ['checkbox', 91], ['text', 90]],
  // 620차 +1: 다 되는 날도 적기(체크)
  'app/quoteview.ts': [['text', 58], ['select', 57], ['textarea', 59], ['checkbox', 57], ['date', 57], ['checkbox', 57], ['checkbox', 57], ['select', 57]],
  'app/ordersample.ts': [['select', 48], ['select', 48], ['select', 48], ['checkbox', 48]],
  'app/sheetsview.ts': [['select', 49], ['text', 50], ['checkbox', 49], ['select', 49], ['checkbox', 49]],
  // 619차: 더할 단계의 이름과 「엣지를 고른 부품만」
  'app/shopview.ts': [['text', 51], ['text', 87], ['checkbox', 52], ['checkbox', 52], ['select', 52]],
  'app/stepview.ts': [['select', 54], ['select', 54]],
  // 618차: 붙인 끝을 보는 법(select), 재질마다의 값 · 판마다의 무게
  'app/checkview.ts': [['select', 55], ['select', 55], ['text', 56], ['checkbox', 55], ['select', 55], ['text', 86], ['text', 86], ['text', 86], ['text', 86]],
  'app/orderview.ts': [['select', 46], ['text', 47], ['checkbox', 46], ['select', 46], ['select', 46]],
  'app/goodsview.ts': [['checkbox', 41], ['checkbox', 104], ['checkbox', 42], ['checkbox', 43]],
  'app/panel.ts': [['checkbox', 8], ['checkbox', 8], ['checkbox', 8]],
  'app/vcb.ts': [['text', 1]],
};
const SRC = resolve(__dirname, '../../src');
const tsFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tsFiles(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []));
const MAKE = /\bh\(\s*'(input|textarea|select)'|createElement\(\s*'(input|textarea|select)'/g;

// ───────────────────────── (2) 측정값 칸 — 다섯 언어 ─────────────────────────

/** 245차 못 읽은 값 알림 원문(vcb.ts KIND_TEXT bad) */
const BAD: Record<VcbKind, string> = {
  length: '길이를 읽지 못했습니다 — 수로 치세요(예: 1200 · 1.2 m · 5\'6")',
  angle: '각도를 읽지 못했습니다 — 도나 경사로 치세요(예: 30 · 22.5° · 1:6)',
};
/** 예시를 차례로 넣으면 칸이 넘기는 값(길이 mm — 기본 단위 mm, 각도 도) */
const WANT: Record<VcbKind, number[]> = { length: [1200, 1200, 1676.4], angle: [30, 22.5, (Math.atan2(1, 6) * 180) / Math.PI] };
const round = (v: number): number => Math.round(v * 1e6) / 1e6;
/** 말풍선 끝 괄호 안 예시(머리 「예:」·「e.g.」·「例:」·「例如：」·「z. B.」를 떼고 「 · 」로 나눔) */
const examples = (text: string): string[] =>
  (/[(（]([^()（）]*)[)）]$/.exec(text.trim())?.[1] ?? '')
    .replace(/^(?:예|e\.g\.|例如|例|z\. B\.)\s*[:：]?\s*/, '')
    .split(' · ')
    .filter(Boolean);

/** DOM이 매크로 작업 세 차례 잇달아 조용할 때까지(MutationObserver — 공용 규칙 13번, 마감 5초) */
async function settle(): Promise<void> {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 3 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
/** 공용 언어 메뉴로 바꾼다(사전을 받은 뒤 번역층까지 — 조건을 마감 시간 안에서 기다림) */
async function choose(code: Code): Promise<void> {
  document.querySelector<HTMLButtonElement>(`.language-list [data-language="${code}"]`)!.click();
  for (const end = Date.now() + 5_000; document.documentElement.lang !== code && Date.now() < end; ) await new Promise((r) => setTimeout(r, 10));
  await settle();
}

let dispose: (() => void) | undefined;
let vcb: Vcb;
/** 3D 보기 자리(넣거나 Esc한 뒤 초점이 가는 곳 — app.ts returnFocus) */
let view: HTMLButtonElement;
/** 측정 도구의 답(넣지 못한 까닭 글, 넣었으면 null) */
let answer: string | null = null;
const got: number[] = [];
const msg = (): HTMLElement => vcb.el.querySelector<HTMLElement>('.vcb-msg')!;
const invalid = (): string | null => vcb.input.getAttribute('aria-invalid');
/** 칸에 초점을 두고 글을 친다(input 사건) */
const type = (text: string): void => {
  vcb.input.focus();
  vcb.input.value = text;
  vcb.input.dispatchEvent(new Event('input', { bubbles: true }));
};
/** Enter: 칸의 폼 넣기(requestSubmit — 칸에서 Enter와 같은 submit 사건) */
const enter = async (): Promise<void> => {
  vcb.el.requestSubmit();
  await settle();
};

beforeAll(async () => {
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  view = root.appendChild(document.createElement('button'));
  vcb = new Vcb({ onSubmit: (v) => (got.push(v), answer), onClearGuides: () => {}, returnFocus: () => view.focus() });
  root.append(vcb.el);
  vcb.show(true);
  dispose = await installLocalization(root);
  await settle();
});
afterAll(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
});

describe('245차: 입력 오류 알림(WCAG 3.3.1·3.3.3)', () => {
  it('src에서 값을 받는 칸(input·textarea·select를 만드는 자리)은 모두 감사 표의 한 줄 — 파일마다 원문 차례의 칸 꼴이 표와 같다(새 칸은 표에 판정을 더한 뒤)', () => {
    const found: Record<string, string[]> = {};
    const invalidAt: string[] = [];
    const editable: string[] = [];
    for (const path of tsFiles(SRC)) {
      const s = readFileSync(path, 'utf8');
      const rel = path.slice(SRC.length + 1).split('\\').join('/');
      for (const m of s.matchAll(MAKE)) {
        const tag = m[1] ?? m[2]!;
        const from = m.index ?? 0;
        (found[rel] ??= []).push(tag === 'input' ? (/type:\s*'(\w+)'/.exec(s.slice(from, from + 300))?.[1] ?? 'text') : tag);
      }
      if (s.includes("'aria-invalid'")) invalidAt.push(rel);
      if (/contentEditable\s*=|['"]contenteditable['"]\s*[:,]/.test(s)) editable.push(rel);
    }
    expect(found).toEqual(Object.fromEntries(Object.entries(FIELDS).map(([f, list]) => [f, list.map(([kind]) => kind)])));
    // 표의 줄은 모두 쓰이고(같은 꼴은 같은 줄), 칸에 잘못된 값을 다는 곳은 오류 글을 내는 측정값 칸뿐, 글을 고치는 칸(contenteditable)은 없음
    expect([...new Set(Object.values(FIELDS).flatMap((list) => list.map(([, row]) => row)))].sort((a, b) => a - b)).toEqual(Object.keys(ROWS).map(Number));
    // 유입 ④-1: 「주소로 열기」 창의 파일 주소 칸도 오류 글을 칸에 잇는다
    // 561차: 축척 직접 넣기 칸(까닭 글은 칸 바로 아래 알림 줄)
    // 579차: 각재 자르기의 칸 둘(까닭 글은 칸 묶음 바로 아래)
    expect(invalidAt).toEqual(['app/barview.ts', 'app/checkview.ts', 'app/costview.ts', 'app/doorview.ts', 'app/drawview.ts', 'app/dropview.ts', 'app/edgeview.ts', 'app/finishview.ts', 'app/fitview.ts', 'app/frontview.ts', 'app/furnview.ts', 'app/hangview.ts', 'app/hingeview.ts', 'app/holeview.ts', 'app/insideview.ts', 'app/installview.ts', 'app/labelview.ts', 'app/leadview.ts', 'app/lightview.ts', 'app/loadview.ts', 'app/matchview.ts', 'app/nestview.ts', 'app/nicheview.ts', 'app/openurl.ts', 'app/ordersample.ts', 'app/packview.ts', 'app/paintview.ts', 'app/poolview.ts', 'app/printscale.ts', 'app/quoteview.ts', 'app/railview.ts', 'app/recut.ts', 'app/resizeview.ts', 'app/routeview.ts', 'app/rowview.ts', 'app/runview.ts', 'app/setsview.ts', 'app/sheetsview.ts', 'app/shopview.ts', 'app/stockview.ts', 'app/topview.ts', 'app/vcb.ts']);
    // 601차: 작업장 화면의 이름표의 번호(까닭 글은 칸 바로 아래)
    expect(ROWS[FIELDS['app/shopview.ts']![0]![1]]!.handling).toMatch(/^오류 글/);
    // 565차: 재단 배치의 칸 넷(까닭 글은 칸 묶음 바로 아래)
    expect(ROWS[FIELDS['app/nestview.ts']![0]![1]]!.handling).toMatch(/^오류 글/);
    expect(ROWS[FIELDS['app/nestview.ts']![3]![1]]!.handling).toMatch(/^오류 글/);
    expect(ROWS[FIELDS['app/labelview.ts']![0]![1]]!.handling).toMatch(/^오류 글/);
    expect(ROWS[FIELDS['app/edgeview.ts']![0]![1]]!.handling).toMatch(/^오류 글/);
    expect(ROWS[FIELDS['app/barview.ts']![1]![1]]!.handling).toMatch(/^오류 글/);
    expect(ROWS[FIELDS['app/furnview.ts']![0]![1]]!.handling).toMatch(/^오류 글/);
    expect(ROWS[FIELDS['app/packview.ts']![5]![1]]!.handling).toMatch(/^오류 글/);
    expect(ROWS[FIELDS['app/drawview.ts']![0]![1]]!.handling).toMatch(/^오류 글/);
    expect(ROWS[FIELDS['app/printscale.ts']![1]![1]]!.handling).toMatch(/^오류 글/);
    expect(ROWS[FIELDS['app/vcb.ts']![0]![1]]!.handling).toMatch(/^오류 글/);
    expect(ROWS[FIELDS['app/openurl.ts']![0]![1]]!.handling).toMatch(/^오류 글/);
    expect(editable).toEqual([]);
  });

  it('(가)(나)(다) 다섯 언어: 못 읽는 글을 쳐 Enter하면 보이는 말풍선 글(그 언어 사전 값)이 칸의 설명이고 aria-invalid, 그 글이 든 예시는 그 언어 화면에서 쳐 넣으면 모두 들어간다', async () => {
    const left: string[] = [];
    for (const lang of CODES) {
      await choose(lang);
      for (const kind of ['length', 'angle'] as const) {
        const at = `${lang} ${kind}`;
        vcb.setKind(kind);
        vcb.setLive(kind === 'length' ? '100 mm' : '45.0°');
        answer = null;
        type('abc');
        await enter();
        const m = msg();
        const text = m.textContent ?? '';
        // (가) 글로(색만이 아니라): 보이는 말풍선·알림 칸(role=status), 한국어 밖 언어는 한글 없음
        expect([m.hidden, m.getAttribute('role'), text !== ''], at).toEqual([false, 'status', true]);
        if (lang !== 'ko') expect(text, at).not.toMatch(/[가-힣]/);
        // (나) 칸에 이음: 잘못된 값 표시와 설명(말풍선)
        expect([invalid(), vcb.input.getAttribute('aria-describedby')?.split(/\s+/).includes(m.id)], at).toEqual(['true', true]);
        // (다) 받는 꼴 예시 셋 — 그 언어 화면에서 차례로 쳐 넣으면 모두 들어가고 말풍선·aria-invalid를 거둔다
        const ex = examples(text);
        expect(ex.length, `${at}: ${text}`).toBe(3);
        got.length = 0;
        for (const e of ex) {
          type(e);
          await enter();
          if (!m.hidden || invalid() !== null) left.push(`${at}: 「${e}」 → ${m.textContent}`);
        }
        expect(got.map(round), at).toEqual(WANT[kind].map(round));
        // 글은 그 언어 사전의 통째 열쇠 값(조각마다 옮긴 글이 아님)
        expect(text, at).toBe(uiText(BAD[kind]));
      }
    }
    expect(left).toEqual([]);
  });

  it('넣지 못한 까닭(커서 방향 — 칸 글이 아니라 상태) 뒤 고치지 않고 넣기 버튼으로 넣어 들어가면 말풍선·aria-invalid를 거둔다(다섯 언어)', async () => {
    const left: string[] = [];
    const go = vcb.el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    for (const lang of CODES) {
      await choose(lang);
      vcb.setKind('length');
      vcb.setLive('100 mm');
      answer = '커서를 잴 방향으로 옮긴 뒤 치세요';
      type('250');
      await enter();
      expect([msg().hidden, msg().textContent, invalid()], lang).toEqual([false, uiText('커서를 잴 방향으로 옮긴 뒤 치세요'), 'true']);
      // 커서를 옮긴 뒤(이제 측정 도구가 넣음) 손가락으로 넣기 버튼 — 칸 글은 그대로(250)
      answer = null;
      go.focus();
      go.click();
      await settle();
      if (!msg().hidden || invalid() !== null) left.push(`${lang}: ${msg().textContent} · aria-invalid=${invalid()}`);
      expect(vcb.input.value, lang).toBe('100 mm');
    }
    expect(left).toEqual([]);
  });

  it('친 것 없이 Enter한 뒤 떠나면(칸이 지금 값으로 돌아감) 거두고, 못 읽는 글이 칸에 남은 채 떠나면 그 글이 보이는 동안 남겼다가 Esc로 거둔다(다섯 언어)', async () => {
    const left: string[] = [];
    for (const lang of CODES) {
      await choose(lang);
      vcb.setKind('length');
      vcb.setLive('100 mm');
      answer = null;
      type('');
      await enter();
      expect([msg().hidden, msg().textContent, invalid()], lang).toEqual([false, uiText('길이를 치세요'), 'true']);
      view.focus();
      await settle();
      if (vcb.input.value !== '100 mm' || !msg().hidden || invalid() !== null) left.push(`${lang}: ${vcb.input.value} · ${msg().textContent} · aria-invalid=${invalid()}`);
      // 못 읽는 글이 남은 채 떠남: 칸에 그 글이 보이는 동안 오류도 남는다 → Esc로 거둠(지금 값으로)
      type('abc');
      await enter();
      view.focus();
      await settle();
      expect([vcb.input.value, msg().hidden, invalid()], lang).toEqual(['abc', false, 'true']);
      vcb.input.focus();
      vcb.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await settle();
      expect([vcb.input.value, msg().hidden, invalid()], lang).toEqual(['100 mm', true, null]);
    }
    expect(left).toEqual([]);
  });
});
