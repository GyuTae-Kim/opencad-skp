// @vitest-environment jsdom
/**
 * 341차 (A): 겹친 비동기 일 견딤 감사(경쟁 상태 — WCAG 3.2.1·3.2.2 뜻밖의 맥락 바뀜과 맞물림, NC 327차와 같은 주제).
 * 사용자가 한 일이 끝나기 전에 다음 일을 하면(여는 도중 다른 파일 열기·「취소」, 늦게 받는 탭 몸통 조각이 오기 전에 패널 닫기, 언어 사전을 받는 사이 다른 언어,
 * 그림 저장 두 번·그리는 사이 다른 파일) 늦게 끝난 앞 일이 뒤 일의 결과를 덮거나·닫은 판이 다시 열리거나·두 번 일하거나·앞 일의 결과·오류가 뒤 문서에 섞이지 않는지 본다.
 * (가) 겹치는 일 표: src/app의 기다림 줄(await·.then(·워커 postMessage/onmessage/onerror/onmessageerror·fetch( — 주석 줄 빼고)을 파일마다 세어 표와 견주고
 *     (새 자리가 생기면 여기서 걸린다 — 막는 꼴을 정해 표에), 사이에 다른 일을 할 수 있는 자리 29마다 막는 꼴의 글이 그 파일에 있는지 본다(표 .runtime/r341/race-table.md).
 * (나) 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 가짜 WebGL2, 해석 워커는 실제 모듈을 같은 스레드에서 — cancel273 꼴, 쥔 요청은 시험이 푼다)에서 차례를 뒤집는다:
 *     ① A 열기 → B 열기 → B 끝 → A 끝(파일 둘·주소 받기와 파일), ② A 열기 → 「취소」 → A 끝, ③ 탭 몸통 조각이 오기 전 패널 닫기 → 조각 옴,
 *     ④ 언어 사전을 받는 사이 다른 언어 → 앞 사전 옴, ⑤ 그림 저장 창·저장 단추 두 번, ⑥ 끈 워커의 늦은 답, ⑦ 끈 워커의 늦은 error·messageerror(둘 다)·닫은 그림 저장 상자의 늦은 실패.
 *     가짜 워커는 끈 뒤에도 답·사건을 넣는다(브라우저보다 나쁜 꼴 — 앱 쪽 막는 꼴만으로 버리는지). 어긴 것 목록 전체를 메시지로.
 * 탭 몸통 조각(infotab)과 언어 사전은 vi.doMock으로 늦춘다(latecall257·plain339 꼴 — vi.resetModules 뒤 앱을 새로 받는다).
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 시계·가짜·문서·번역층을 되돌린다(18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { fastClosest } from './fast-closest';

// 367차(시간만 — 시험·단언 그대로): 이 파일 동안만 jsdom closest를 matches 오르기로 하고 같은 DOM 판 동안 답을 기억한다(언어를 바꿀 때 번역층이
// 글 마디마다 부르는 closest의 선택자 다시 풀기 — 275·276·279차 uilang 꼴, tests/app/fast-closest.ts)
fastClosest({ memo: true });

type AppModule = typeof import('../../src/app/app');
type PanelModule = typeof import('../../src/app/panel');
type RecentModule = typeof import('../../src/app/recent');
type I18nModule = typeof import('../../src/app/i18n');
type RecentEntry = import('../../src/app/recent').RecentEntry;
type RecentData = import('../../src/app/recent').RecentData;

const SRC = resolve(__dirname, '../../src');
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');
const see = (bad: string[], what: string, ok: boolean): void => void (ok || bad.push(what));

// ───────────────────────── (가) 겹치는 일 표 ─────────────────────────

/** 기다림 줄(주석 줄 빼고) */
const WAIT = /\bawait\b|\.then\(|postMessage|onmessage|onerror|onmessageerror|fetch\(/;
const isComment = (l: string): boolean => /^\s*(?:\/\/|\*|\/\*)/.test(l);
/**
 * src/app 파일마다 기다림 줄 수(128줄 13파일) — 같은 일 안 기다림(그림 만들기 11·최근 문서 저장소 41·예제 2·복사 1 등)도 센다.
 * 364차 +6: 「모두 지우기」의 누를 때 모습 읽기(app.ts snapshot 부름 1·recent.ts snapshot 1·clearSeen 4) — 아래 자리 표 364차 줄
 * 378차 +2: 최근 문서 저장소 기록 열기(recent.ts tx — 연결 기다림 1·닫힌 연결이면 다시 열기 1; 부르던 일곱 자리는 `(await open()).transaction` → `await tx(` 같은 수) — 아래 자리 표 378차 줄
 * 484차 +4: 저장 공간 넘침이면 오래된 최근 문서를 지우고 한 번 더 넣기(recent.ts add 안 — 넣기 감싸기 1·목록 읽기 1·지우기 1·다시 넣기 1). 같은 add 일 안의 기다림이라
 * 새 자리 0 — 사이에 다른 파일을 열어도 「최근 문서 남기기」 자리(app.ts가 add 결과를 기다린 뒤에만 다시 그림)가 막는다(quotatrim484)
 * 485차 +1: 주소로 받는 파일의 몸 조각 읽기(openUrl — `await reader.read()`). 같은 받기 일 안의 기다림이라 새 자리 0 — 사이에 다른 열기가 오면
 * 차례 번호(seq — 단계 글을 쓰지 않음)와 그 열기의 setBusy가 urlAbort로 받기를 끊는 273차 자리가 막는다(urlopen485)
 */
const WAITS: Record<string, number> = {
  // 유입 ④-1 +6: 다른 사이트 확인 창(한 박자·사전·고르기·받기 — openRemote 넷, launch 갈래 하나)·링크 복사 결과 알림(.then) — 아래 자리 표 유입 ④-1 줄.
  // 유입 ④-2 +2: 공유용 HTML 조각 받기(.then)·만들어 내려받기(await) — 아래 자리 표 유입 ④-2 줄. 유입 ⑤ +1: 위챗 알림 띠 조각 받기(.then)
  // 558차 +1: 컴포넌트 목록 CSV 조각 받기(.then) — 아래 자리 표 558차 줄
  // 559차 +1: 3D 파일 저장 창 조각 받기(.then)
  // 561차 +1: 앞 판과 견주기 조각 받기(.then) — 아래 자리 표 561차 줄
  // 563차 +1: 판 부품 목록 조각 받기(.then) — 아래 자리 표 563차 줄
  // 600차 +1: 도면 한 벌의 조각 — 600차 줄
  'app.ts': 53,
  // 590차: 나눠 돌기(pace)를 치수 도면과 함께 써 옮김 1 — 아래 자리 표 589·590차 줄
  'apartmesh.ts': 1,
  // 589차: 조립 그림의 셈·사본·번호를 나눠 돌기 5·인쇄할 그림 2 — 아래 자리 표 589차 줄
  // 591차 +3: 작업 묶음에 넣을 쪽(부품 떼기·번호를 놓을 자리를 나눠 보기) — 아래 자리 표 591차 줄
  // 592차 +4: 가구를 나눌 때까지 기다리기, 가구마다의 쪽을 차례로 찍기 — 아래 자리 표 592차 줄
  // 617차 +1: 지은 부엌을 화면에 맞추기(접었거나 다른 가구로 옮겼으면 하지 않는다 — turn === this.turn)
  'apartview.ts': 15,
  'attrview.ts': 1,
  'client.ts': 8,
  'clipboard.ts': 1,
  // 561차: 다른 SKP를 새 해석 워커에서 견주기 1 — 아래 자리 표 561차 줄
  'compareview.ts': 1,
  'core.ts': 3,
  // 561차 +4: 축척이 있는 인쇄(renderPaper — 코어 그림 풀기·덧그림·한 쪽 캔버스 toBlob, 덧그림 도우미를 나눈 한 줄) — run의 막는 꼴 안
  'exporter.ts': 17,
  // 559차: 3D 파일 만들기(새 해석 워커)·공유 2 — 아래 자리 표 559차 줄
  'exportmesh.ts': 2,
  'i18n.ts': 3,
  'infotab.ts': 2,
  'measure.ts': 1,
  // 565차: 재단 배치를 나눠 셈하기 1·배치와 DXF 쓰기 2 — 아래 자리 표 565차 줄
  // 593차 +1: 기억한 돌리기를 되살리는 중이면 그 뒤에 배치 — 593차 줄
  // 595차 +1: 남은 부품을 골랐으면 그것까지 넣어 한 번 더 셈 — 565차 줄(셈마다 제 일감인지 본다)
  // 601차 +1: 작업장 화면이 칸을 거치지 않고 앉히기 — 601차 줄
  // 611차 +1: 무늬를 잇지 않았을 때의 장수(그사이 다시 배치하면 버린다) — 565차 줄
  // 612차 +1: 모든 원판의 걸음을 나눠 더하기(그사이 다시 배치했으면 버린다 — this.plan === plan). 칸은 그대로 쓰고 합만 바뀐다 — 565차 줄
  // 624차 +1: 라우터 프로그램의 조각 받기 — 624차 줄(다시 그렸으면 새 자리가 이어 그린다)
  // 629차 +1: 맞물려 앉혀 보기(그사이 다시 배치하면 버린다 — run이 제 일감인지 본다) — 565차 줄
  // 631차 +1: 여러 현장을 저마다 따로 맞물려 앉힌 수 셈하기(그만두면 버린다)
  'nestview.ts': 11,
  // 624차: 프로그램 짓기(차례가 지났으면 버린다)와 묶어 받기
  'routeview.ts': 2,
  // 625차: 가구와 철물을 기다리기 · 판 찾기 · 짓기와 모으기(차례가 지났으면 버린다). 서랍: 가구와 철물을 기다리기 · 서랍을 찾기와 셈하기(〃) — 625차 줄
  // 632차 -1: 다시 하기가 마지막 셈 하나만 기다린다
  'topview.ts': 10,
  'holeview.ts': 7,
  // 626차: 여러 화면이 나눠 쓰는 모형 짓기(차례가 지났으면 두지 않는다 — 부른 화면이 alive()를 본다)
  // 632차 +1: 차례로 고치는 길이 마지막에 시작한 셈까지 기다리기(그만둔 셈만 기다리면 답이 없는 채로 짓는다)
  'checkjob.ts': 2,
  // 631차 벽에 다는 장의 고정: 가구와 철물, 설치도의 벽과 잰 벽을 기다리기 · 셈하기(차례가 지났으면 버린다), 적어 두기와 DXF 짓기 — 631차 줄
  'hangview.ts': 15,
  // 634차 이어진 장의 폭 나누기: 가구 · 철물 · 설치도의 자리를 기다리기와 줄 읽기(차례가 지났으면 버린다), 적어 두기, 줄의 폭을 나눈 가구 짓기와 모음에 더하기 — 634차 줄
  // 636차 +1: 두 줄을 함께 지을 때 옆 벽의 줄의 부탁(철물의 틀)까지
  'rowview.ts': 16,
  // 636차 앞판의 줄과 틈 맞추기: 가구 · 철물 · 점검의 모형을 기다리기와 앞판 읽기(차례가 지났으면 버린다), 적어 두기, 맞춘 가구 짓기와 모음에 더하기 — 636차 줄
  'frontview.ts': 14,
  // 638차 장 안의 선반 · 서랍 · 칸막이: 가구 · 철물을 기다리기와 장 읽기(차례가 지났으면 버린다), 적어 두기, 바꾼 장 짓기와 모음에 더하기 — 638차 줄
  // 639차: 모형의 앞판을 읽기(+1 — 차례가 지났으면 버린다)
  // 640차: 레일을 철물로 세기(철물 목록을 기다린 뒤 그 목록에만 적는다 — 다른 문서면 그 목록도 다르다) +2
  'insideview.ts': 16,
  // 637차 짠 문의 홈과 장부: 가구 · 철물 · 점검의 모형을 기다리기와 문 읽기(차례가 지났으면 버린다), 적어 두기, 홈을 넣은 가구 짓기와 모음에 더하기 — 637차 줄
  'doorview.ts': 11,
  // 635차 SketchUp으로 되돌리기: 가구를 나눌 때까지와 파일 만들기(보던 가구를 떠났으면 버린다 — gone), 만들기 — 635차 줄
  'backview.ts': 3,
  // 633차 위에서 놓는 인덕션과 개수대: 가구와 철물을 기다리기 · 셈하기(차례가 지났으면 버린다), 적어 두기, 구멍을 낸 가구 짓기 — 633차 줄
  'dropview.ts': 13,
  // 632차 가구 속의 조명: 가구와 철물을 기다리기 · 셈하기(차례가 지났으면 버린다), 적어 두기, 홈과 구멍을 낸 가구 짓기 — 632차 줄
  // 633차 +2: 답이 나올 때까지 기다리기와 작업 묶음에 넣을 쪽(차례가 지났으면 버린다 — alive())
  'lightview.ts': 12,
  // 630차 가전이 들어갈 자리: 가구와 철물, 잰 벽을 기다리기 · 칸 찾기 · 가전마다 놓아 보기(차례가 지났으면 버린다), 표 읽기와 3D에서 고른 둘레 — 630차 줄
  'nicheview.ts': 19,
  // 630차 +2: 가전의 자리의 답(〃)
  // 626차: 화면마다의 답을 차례로 받기(차례가 지났으면 버린다 — if (!alive()) return, 모으는 사이 달라졌으면 한 번 더) — 626차 줄
  // 631차 +2: 벽에 거는 고정의 답(〃)
  // 633차 +2: 가구 속의 조명과 위에서 놓는 기구의 답(차례가 지났으면 버린다)
  'surveyview.ts': 23,
  'railview.ts': 10,
  // 611차: 가구를 나누고 철물을 셀 때까지 · 앞을 보는 판 찾기 · 나눌 데마다의 장수 — 611차 줄
  // 616차: 모은 현장이면 앞을 보는 판을 다시 찾지 않는다. 모을 때 이 파일의 판과 묶음을 줌 +1(찾은 다음 — 차례가 지났으면 주지 않는다)
  'matchview.ts': 8,
  // 602차: 이 파일에 기억한 것을 되살릴 때까지 기다린 뒤 원재 셈하기 — 593차 줄
  'barview.ts': 1,
  'panel.ts': 2,
  // 563차: 새 해석 워커에서 판 부품 찾기 1 — 아래 자리 표 563차 줄
  // 574차 +2: 엣지로 고른 변을 더한 DXF 적기 — 아래 자리 표 574차 줄
  // 589차 +1: 조립 그림 조각 받기 — 〃
  // 590차 +1: 치수 도면 조각 받기 — 〃
  // 591차 +3: 작업 묶음 조각 받기, 조립 그림과 치수 도면의 조각 받기를 나눠 씀 — 〃
  // 592차 +6: 가구 나누기 조각 받기를 셋이 나눠 씀 — 〃
  // 593차 +2: 가구를 미리 나눠 두기·돌리기 적기 — 593차 줄
  // 594차 +5: 번호를 정할 때까지 목록 미루기 1·정하고 되살리기 2·저장과 인쇄 뒤에 번호 적기 1·앞 판의 번호 1·앞 판의 번호 이어 쓰기 2 — 594차 줄
  // 596차 +3: 철물 목록 조각 받기(가구 나누기 조각을 나눠 씀) — 아래 자리 표 596차 줄
  // 597차 +5: 철물의 조각 빼기(고른 것을 적고 · 번호를 다시 정하고 · 센 다음에 그리기) — 아래 자리 표 597차 줄
  // 598차 +3: 재료비 셈 조각 받기(〃) — 아래 자리 표 598차 줄
  // 599차 +2: 재단 의뢰표의 조각과 그 앞에 받는 가구 나누기의 조각 — 599차 줄
  // 601차 +6: 작업장의 조각과 그 앞에 받는 가구 나누기의 조각 — 601차 줄
  // 603차 +3: 조립 설명서의 조각과 그 앞에 받는 가구 나누기의 조각 — 603차 줄
  // 604차 +2: 만들기 전 점검의 조각과 그 앞에 받는 가구 나누기의 조각 — 604차 줄
  // 605차 +2: 견적서의 조각과 그 앞에 받는 가구 나누기의 조각 — 605차 줄
  // 606차 +3: 포장과 출고의 조각과 그 앞에 받는 가구 나누기의 조각 — 606차 줄
  // 608차 +4: 설치도의 조각과 그 앞에 받는 가구 나누기의 조각 — 608차 줄. 만들기 전 점검의 조각 받기를 작업 묶음과 나눠 씀 — 604차 줄
  // 609차 +9: 여러 현장 함께 재단의 조각 · 이 파일의 부품 모으기 · 다른 SKP 읽기 — 609차 줄
  // 610차 +11: 가진 재료와 발주의 조각과 그 앞에 받는 것, 모은 현장인지 보기, 모을 때 철물 세기 — 610차 줄
  // 611차 +4: 무늬 잇기의 조각과 그 앞에 받는 것, 기억한 묶음이 있을 때 먼저 받기, 모을 때 함께 담기 — 611차 줄
  // 613차 +4: 철물 구멍의 틀의 조각 받기 셋과 점검이 그 답을 기다리기(문서가 바뀌었으면 버린다 — host.doc() !== d)
  // 614차 +16: 크기를 바꾼 가구의 조각 받기와 짓기(차례와 문서가 바뀌었으면 버린다), 지은 가구의 목록을 따로 여는 것, 벌마다 모으기, 모음의 조각 받기를 나눔 — 614차 줄
  // 615차 +17: 마감 바꿔 보기의 조각 받기와 다시 칠하기, 화면 없는 탭 하나로 안마다 셈하기(기다릴 때마다 alive()를 본다), 견적서의 조각 받기를 나눔 — 615차 줄
  // 616차 +4: 현장 벽에 맞추기의 조각 받기와 다시 짓기, 이 파일을 모을 때 앞을 보는 판을 찾기 — 616차 줄
  // 617차 +8: 벽 채우기의 조각 받기와 철물 구멍의 자리, 지은 부엌의 목록을 읽고 앞을 맞추고 3D에 세우기, 모음에 더할 목록 읽기 — 617차 줄
  // 618차 +2: 처지는 선반에서 「크기를 바꾼 가구」를 펴고 그 가구의 새 폭을 넣어 두기(펴는 사이 다시 찾았으면 펴지지 않아 그만둔다)
  // 619차 +1: 이름표의 QR을 켜면 파일의 지문과 부품의 GUID를 읽을 때까지(펴는 사이 접었으면 그리지 않는다)
  // 620차 +5: 공정 시간과 납기의 조각 받기와 가구를 나눌 때까지, 넣을 부품 모으기 — 620차 줄(그사이 다른 문서를 열거나 다시 찾았으면 그만둔다)
  // 621차 +2: 다시 만들기의 조각 받기와 파일의 지문(그사이 다른 문서를 열었으면 그만둔다) — 621차 줄
  // 622차 +7: 칠하기의 조각 받기와 가구를 나눌 때까지, 재료비와 납기가 칠할 넓이를 묻기 — 622차 줄(그사이 다른 문서를 열거나 다시 찾았으면 그만둔다)
  // 623차 +7: 문의 경첩과 쇼바의 조각 받기와 가구를 나눌 때까지, 철물 구멍의 틀 열기, 모음에 담을 칠할 넓이 — 623차 줄(그사이 다른 문서를 열거나 다시 찾았으면 그만둔다)
  // 625차 +7: 콘센트와 전선 구멍, 서랍과 레일의 조각 받기와 가구를 나눌 때까지 — 625차 줄(〃)
  // 626차 +9: 가구마다 확인의 조각 받기와 가구를 나눌 때까지, 누른 줄의 화면을 펴고 답을 기다리기 — 626차 줄(그사이 다른 문서를 열거나 다시 찾았으면 그만둔다)
  // 627차 +4: 상판을 나누고 잇기의 조각 받기와 가구를 나눌 때까지, 모음에 담을 가구마다의 답(그사이 목록이 바뀌었으면 그만둔다) — 627차 줄
  // 629차 +1: 차례로 짓는 일을 나눈 것(기다린 다음 다른 차례가 시작했으면 쥔 장면을 놓지 않는다) — 628차 줄
  // 630차 +10: 가전이 들어갈 자리의 조각 받기와 가구를 나눌 때까지, 잰 벽을 놓을 틀과 가구마다 확인 · 설치도 · 제안서에 줄 답, 크기를 바꾼 가구를 차례의 첫째로 짓기 — 630차 줄과 628차 줄(그사이 다른 문서를 열거나 다시 찾았으면 그만둔다)
  // 631차 +6: 벽에 다는 장의 고정의 조각 받기와 가구를 나눌 때까지, 가구마다 확인 · 설치도에 줄 답 — 631차 줄(그사이 다른 문서를 열거나 다시 찾았으면 그만둔다)
  // 632차 +5: 가구 속의 조명의 조각 받기와 가구를 나눌 때까지, 앞의 고침을 지은 가구에서 다시 셈하기 — 632차 줄(〃), 크기의 칸을 가구를 다 나눈 다음에 펴기
  // 633차 +9: 위에서 놓는 인덕션과 개수대의 조각 받기와 가구를 나눌 때까지, 조립 설명서와 가구마다 확인 · 설치도에 줄 답 — 633차 줄(그사이 다른 문서를 열거나 다시 찾았으면 그만둔다)
  // 634차 +4: 이어진 장의 폭 나누기의 조각 받기와 가구를 나눌 때까지(그사이 다른 문서를 열거나 다시 찾았으면 그만둔다)
  // 635차 +3: SketchUp으로 되돌리기의 조각 받기와 가구를 나눌 때까지(그사이 다른 가구를 열었으면 그만둔다), 마감을 바꿔 지은 물음 적기
  'platesview.ts': 232,
  // 613차: 견주기(가구 나누기 · 철물 목록 · 나눠 셈하기마다 차례가 지났으면 버린다 — turn === this.turn)와 가져온 파일 읽기, 점검이 답을 기다리기
  // 614차 +2: 모을 때와 크기를 바꿀 때 견준 답을 기다리기
  'setsview.ts': 8,
  // 614차: 지금 크기 재기 · 짓기 · 벌마다 짓기 · 표 읽기(기다릴 때마다 차례가 지났으면 버린다 — turn === this.turn) — 614차 줄
  // 618차 +1: 새 폭을 넣기 전에 그 가구의 크기 재기(〃)
  // 619차 +1: 점검에서 온 새 두께를 넣기 전에 그 가구의 크기 재기(〃)
  // 630차 +3: 기억한 크기로 다시 재고 짓기(차례로 고칠 때 — 차례가 지났으면 버린다)
  // 631차 +1: 나머지와 함께 다시 짓기(차례가 지났으면 버린다)
  'resizeview.ts': 20,
  // 615차: 갈래 찾기 · 안마다 다시 칠하기와 셈 · 나란히 세우기 · 그 안으로 보기, 제안서의 그림 찍기와 평면도(기다릴 때마다 차례가 지났으면 버린다 — turn === this.turn) — 615차 줄
  // 616차 +3: 재질의 그림 읽기 · 줄이기 · 적기(그사이 목록이 바뀌었거나 그 재질을 지웠으면 넣지 않는다) — 616차 줄
  'finishview.ts': 13,
  'finishpics.ts': 7,
  // 617차: 장의 보관함 읽기 · 쓰기(쓰는 것은 보관한 차례대로 하나씩 — 도우미 run이 여닫기까지)
  'cabstore.ts': 8,
  // 617차: 가구의 크기 재기 · 철물 세기 · 보관함 읽기 · 보관하기 · 짓기 · 모음에 더하기 · 파일 읽기(기다린 다음 차례가 지났으면 버린다 — turn === this.turn. 보관하기는 재던 것이 끝난 다음의 가구로 한다) — 617차 줄
  // 618차 +1: 귀의 필러를 문이 열릴 만큼으로 정하며 다시 짓기(지을 때마다 차례가 지났으면 버린다)
  'runview.ts': 20,
  // 616차: 설치도를 잴 때까지 · 가구와 벽 모으기 · 문을 열어 보기 · 짓기 · 파일 읽기 · DXF(기다릴 때마다 차례가 지났으면 버린다 — turn === this.turn) — 616차 줄
  // 617차 +1: 여러 현장 함께 재단에 더하기(그사이 접었거나 고쳤으면 말하지 않는다)
  // 626차 +8: 잰 벽마다의 답을 차례로 내기(가구마다 확인이 따로 만든 것에서만 — 차례가 지났으면 null)와 적은 다음에 알리기
  // 630차 +3: 가전이 들어갈 자리에 줄 벽을 놓기(〃 — 차례가 지났으면 null)
  'fitview.ts': 24,
  // 630차 +1: 가전마다의 답을 기다리기(그사이 바뀌었으면 버린다)
  'proposalview.ts': 9,
  // 610차: 엑셀 파일 만들기 · 장부 CSV와 장부 파일 읽기 — 610차 줄
  'stockview.ts': 3,
  // 620차: 부품 모으기 · 셈하기 셋 · 다시 셈하기 · 견적서가 묻는 날 · 엑셀 파일 · 걸린 시간 적기(기다릴 때마다 차례가 지났으면 버린다) — 620차 줄
  'leadview.ts': 10,
  // 622차: 가구와 철물을 기다리기 · 셈하기 · 엑셀 파일 — 622차 줄(차례가 지났으면 버린다)
  'paintview.ts': 6,
  // 623차: 가구와 철물을 기다리기 · 문을 찾기와 셈하기 — 623차 줄(차례가 지났으면 버린다)
  'hingeview.ts': 9,
  // 621차: 장부와 철물을 읽을 때까지 — 621차 줄(그사이 다른 한 장을 열었으면 버린다)
  'remakeview.ts': 2,
  // 609차: 적어 둔 모음 읽기 · 저마다의 파일의 기억 · 더할 파일 읽기 · 인쇄할 쪽 — 609차 줄
  // 614차 +1: 지은 가구들을 하나씩 더하기
  // 620차 +2: 다른 기기의 모음과 합치기 전에 저마다의 파일의 기억 읽기(그사이 모음이 바뀌었으면 그만둔다), 납기를 셈할 때도(〃)
  'poolview.ts': 20,
  'poolstore.ts': 7,
  // 604차: 가구를 나누고 철물을 셀 때까지 · 모형 모으기 · 점검 · 인쇄할 쪽의 그림 — 604차 줄
  // 607차 +1: 고른 여는 법을 적은 뒤 조립 차례를 다시 정하게 함 — 604차 줄(그사이 목록이 바뀌었으면 조립 차례의 차례(turn)도 지나 버린다)
  // 608차 +2: 작업 묶음에 넣을 쪽 — 591차 줄(그사이 다시 점검하기 시작했으면 그 답으로 다시 만든다)
  // 613차 +1: 철물 구멍의 틀로 견준 답을 기다린 다음(alive)
  // 618차 +1: 처짐과 넘어짐의 셈(차례가 지났으면 버린다)
  // 618차 검토 +4: 누른 인쇄와 CSV가 도는 점검을 기다리기(접었거나 목록이 바뀌었으면 그만두고 말한다), 작업 묶음도 다시 시작시키지 않고 기다리기
  // 626차 +2: 지금의 값으로 낸 답을 기다리기(가구마다 확인) — 다시 점검했으면 그 답까지 기다린다
  'checkview.ts': 18,
  // 605차: 가구와 철물, 재료비를 셀 때까지 5 · 종이에 넣을 크기와 그림, 달라진 것 · 장면의 그림 · 로고 읽기 — 605차 줄
  // 615차 +1: 마감을 견줄 때 고객의 합계만 내기
  // 620차 +1: 다 되는 날(만드는 동안 바뀌면 인쇄하지 않는 605차의 셈 안)
  'quoteview.ts': 22,
  // 608차: 가구를 나눌 때까지 · 재기 · 그림 그리기 · 인쇄 · 차례 적기 — 608차 줄
  // 609차 +4: 작업 묶음에 넣을 쪽(그사이 고른 것이 바뀌었으면 처음부터 다시) · DXF — 608차 줄
  // 630차 +2: 가전마다의 답을 종이에 넣기(〃)
  // 631차 +2: 장마다의 고정을 종이에 넣기(〃)
  // 633차 +2: 상판에 놓을 기구의 표(차례가 지났으면 버린다 — turn !== this.turn)
  'installview.ts': 22,
  // 606차: 가구와 철물을 셀 때까지 · 크기와 무게 모으기 — 606차 줄
  'loadview.ts': 6,
  'recent.ts': 47,
  'release.ts': 13,
  'sample.ts': 2,
  // 590차: 치수 도면을 나눠 그리기 2·DXF를 나눠 적기 1 — 아래 자리 표 590차 줄
  // 591차 +1: 작업 묶음에 넣을 쪽 — 591차 줄
  // 592차 +2: 가구를 나눌 때까지 기다리기 — 〃
  // 612차 +1: 가구를 나누기 전에 고른 앞은 나눈 다음 그 가구의 것으로 적는다(그사이 다른 가구를 골랐으면 지금 보는 가구) — 590차 줄
  'sizeview.ts': 7,
  // 592차: 가구 나누기(나눠 셈 · 안을 나누기) — 〃
  // 593차 +4: 지문을 받을 때까지·기억한 번호 되살리기·지운 것 되돌리기 — 아래 자리 표 593차 줄
  // 594차 +5: 부품 번호 잇기(열 때·지운 것 되돌리기·견주는 앞 판·앞 판의 번호 이어 쓰기 2) — 594차 줄
  // 596차 +1: 새로 자를 것을 나눠 견주기 — 596차 줄
  // 597차 +4: 앞 판에서 고른 대로 다시 나누기 · 번호를 붙인 묶음 찾기 · 지운 것 되돌리기 — 597차 줄
  // 601차 +5: 앞 판의 표시 잇기 1 · 다른 기기의 표시 읽기 4 — 601차 줄
  // 621차 +1: 겹쳐 놓인 묶음 찾기(그사이 다시 나눴으면 버린다)
  'furnview.ts': 23,
  // 601차: 가구를 나눌 때까지 · 원판에 앉히기 · 표시 파일 읽기 · 화면 켜 두기 — 601차 줄
  // 602차 +1: 옮겨 온 배치가 이 기기의 부품과 맞지 않으면 다시 앉히기 — 601차 줄
  // 603차 +3: 조립 설명서의 조각과 차례를 정할 때까지 — 603차 줄
  // 606차 +2: 묶음의 조각과 묶음을 나눌 때까지 — 606차 줄
  // 608차 +2: 설치도의 조각과 놓을 자리를 잴 때까지 — 608차 줄
  // 619차 +3: QR로 찾기 · 남은 것의 표를 내기 전에 가구를 나눌 때까지 · 엑셀 파일 만들기 — 619차 줄
  // 621차 +4: 다시 만들기의 조각 받기(바쁨 깃발, 그사이 닫거나 목록이 바뀌었으면 그만둔다)와 3D에서 고른 것으로 여는 차례 — 621차 줄
  'shopview.ts': 21,
  // 619차: 읽을 수 있는지 묻기 · 카메라 켜기와 읽기 · 사진 읽기 — 619차 줄
  'scan.ts': 9,
  // 603차: 가구를 나누고 철물을 셀 때까지 · 차례 정하기 · 그림 그리기 · 인쇄할 쪽 짓기 — 603차 줄
  // 608차 +3: 작업 묶음에 넣을 쪽 — 591차 줄(만드는 동안 차례나 가구가 달라졌으면 처음부터 다시)
  // 633차 +2: 조명과 전선을 받기(부품의 차례는 그대로 두고 적을 것만 바꾼다)
  'stepview.ts': 19,
  // 596차: 가구를 나눌 때까지 기다려 철물을 나눠 세기 2 — 〃
  // 640차: 레일이라고 한 것을 세기 앞에서 다 세기를 기다린다 +1
  'goodsview.ts': 3,
  // 598차: 가구를 나누고 철물을 셀 때까지 3 · 값 파일 읽기 1 — 598차 줄
  // 622차 +1: 칠할 넓이를 기다리기 — 598차 줄(그사이 목록이 바뀌었으면 버린다)
  'costview.ts': 5,
  // 599차: 엑셀 파일 만들기 · 서식 파일 읽기 · 표 복사 · 가구를 나눌 때까지 — 599차 줄
  // 600차 +1: 업체의 견본 읽기 — 600차 줄
  'orderview.ts': 5,
  'ordersample.ts': 1,
  // 600차: 도면 한 벌의 재기 · 그리기 · 음영 그림 찍기 · DXF — 600차 줄
  'sheetsview.ts': 7,
  'sheetshot.ts': 2,
  // 593차: 파일의 지문 1 — 〃
  'keep.ts': 1,
  // 593차: 가구를 나누는 중이면 이름표 인쇄를 그 뒤로 1 — 〃
  // 619차 +1: QR을 넣을 것을 읽을 때까지 — 619차 줄
  'labelview.ts': 2,
  // 591차: 작업 묶음의 쪽을 나눠 만들기 — 아래 자리 표 591차 줄
  // 592차 +7: 가구를 나눌 때까지 기다리기, 가구마다의 쪽 — 〃
  // 596차 +1: 철물을 셀 때까지 기다리기 — 591차 줄
  // 598차 +1: 재료비를 셀 때까지 기다리기 — 〃
  // 608차 +8: 철물을 먼저 셈 · 점검과 조립 설명서의 조각과 쪽 — 591차 줄
  // 609차 +3: 설치도의 조각과 쪽 — 〃
  // 623차 +3: 문의 경첩과 쇼바를 기다리기(〃)
  // 625차 +3: 서랍과 레일을 기다리기(〃)
  // 626차 +3: 가구마다 확인을 기다리기(〃)
  // 630차 +3: 가전마다의 답을 기다리기(〃)
  // 631차 +3: 장마다의 고정을 기다리기(〃)
  // 633차 +4: 조명과 위에서 놓는 기구의 답 기다리기와 쪽 받기(〃)
  'packview.ts': 47,
  // 유입 ④-2: 공유용 HTML 만들기(공용 모듈 — 원본 읽기·압축) 1
  'sharehtml.ts': 1,
  // 572차: 새 해석 워커에서 두 판의 부품 견주기 1 — 아래 자리 표 572차 줄
  // 594차 +1: 앞 판에서 뽑은 번호 — 594차 줄
  'versusview.ts': 2,
};
type Verdict = '막음' | '해 없음' | '고침' | '판단';
/** 사이에 다른 일을 할 수 있는 자리: [무엇, 그 사이 할 수 있는 일, 막는 꼴 글([파일, 글]…), 판정] */
const SITES: [what: string, between: string, guards: [string, string][], verdict: Verdict][] = [
  ['파일 열기·여러 파일 놓기', '다른 파일 열기·「취소」·Esc', [['app.ts', 'if (ok) void this.keepRecent(file, name);'], ['app.ts', 'if (ok) this.onlyFirst(more.length + 1, f.name);']], '막음'],
  ['최근 문서 열기', '다른 파일 열기·「취소」', [['app.ts', 'const got = await this.recent.open(e.id);']], '막음'],
  ['주소 파일 받기', '다른 파일 열기·「취소」', [['app.ts', 'const ac = (this.urlAbort = new AbortController());'], ['app.ts', 'this.urlAbort?.abort();']], '막음'],
  ['예제 열기', '다른 파일 열기·「취소」', [['app.ts', "sample = await import('./sample');"]], '막음'],
  ['주소·공유로 띄움(launch·openShared)', '다른 파일 열기', [['app.ts', 'const data = await this.recent.take(key);']], '막음'],
  ['openBlob 기다림 다섯(해석·한 프레임·3D 보기·놓기 조각·올리기)·지문', '다른 파일 열기·「취소」', [['app.ts', 'if (seq !== this.openSeq || this.doc !== doc) return false;'], ['app.ts', 'if (this.dropPrint === drop) this.dropPrint = null;']], '막음'],
  ['해석 워커 답(onmessage)', '「취소」·뒤 열기(워커를 끔)', [['client.ts', 'const p = this.pending.get(m.id);']], '막음'],
  ['해석 워커 error·messageerror', '「취소」·뒤 열기·큰 모형 결과 뒤(워커를 끔)', [['client.ts', 'if (this.worker !== w) return;']], '고침'],
  ['지문 워커 답·오류', '다른 파일 열기·「취소」', [['client.ts', "if (m && m.type === 'print' && m.id === id) end(m.digest);"], ['client.ts', 'if (this.pending.get(id) !== p) return;']], '막음'],
  ['놓기 조각을 받으면 그 열기의 워커에 알림(defer)', '「취소」·뒤 열기', [['client.ts', "() => w.postMessage({ type: 'defer' } satisfies DeferNotice),"]], '해 없음'],
  ['3D 보기 만들기(코어 조각)', '다른 파일 열기', [['app.ts', 'if (this.viewer) return true;']], '막음'],
  ['치수 끝 표시 조각', '다른 파일 열기', [['app.ts', 'if (this.overlay !== ov) return;']], '막음'],
  ['문맥 복구 조각', '다른 파일 열기', [['app.ts', 'if (this.ctxWatch) return this.ctxWatch;']], '막음'],
  ['측정 도구 처음 켜기', '같은 단추 다시·Esc·다른 파일', [['app.ts', 'if (this.measureTool || !v || !o) return this.measureTool;'], ['core.ts', 'return this.loadingValue ? this.wantValue : null;'], ['app.ts', "if (want) this.showNotice('error', '측정 도구를 열 수 없습니다'"]], '막음'],
  ['측정 결과 복사', '다른 파일 열기', [['app.ts', "else this.showNotice(ok ? 'info' : 'error', t, '', true);"]], '해 없음'],
  // 유입 ④-1: 링크 복사 결과는 가벼운 알림 하나(떠 있는 경고·오류를 덮지 않음) — 그 사이 다른 파일을 열어도 알림만
  ['링크 복사(유입 ④-1)', '다른 파일 열기', [['app.ts', "void copyText(openUrlLink(location.href, url)).then((ok) => this.showNotice(ok ? 'info' : 'error', ok ? '링크를 복사했습니다' : '링크를 복사하지 못했습니다', '', true));"]], '해 없음'],
  // 유입 ④-1: 확인 창이 고르기를 기다리는 사이 「주소로 열기」는 막고(창은 하나), 끌어 놓은 파일이 먼저 열려도 「열기」의 받기가 openSeq로 그것을 밀어낸다(사용자가 고른 차례)
  // 유입 ④-2: 공유 조각을 받고 HTML을 만드는 사이 같은 단추는 버리고(만드는 중 깃발), 다른 파일을 열어도 누른 때의 문서(원본·이름)를 저장한다
  ['공유용 HTML로 저장(조각 받기·만들기 — 유입 ④-2)', '같은 단추 다시·다른 파일 열기', [['app.ts', 'if (!d || this.shareSaving) return;'], ['app.ts', '.finally(() => (this.shareSaving = false));']], '막음'],
  ['컴포넌트 목록 CSV(조각 받기 — 558차)', '같은 단추 다시(한 벌 더 받음)·다른 파일 열기(누를 때의 문서와 그 줄을 적는다)', [['app.ts', 'm.savePartsCsv(d, rows());'], ['infotab.ts', 'p.host.saveParts!(() => partRows(d))']], '해 없음'],
  // 559차: 창을 닫거나 취소하거나 다른 문서를 열면 워커를 끝내고, 끝난 일은 저장도 알림도 하지 않는다. 공유 창이 떠 있는 동안 또 누르면 버린다
  ['3D 파일 저장(조각 받기 — 559차)', '같은 단추 다시·다른 파일 열기(그때의 문서로 창 하나)', [['app.ts', 'if (this.meshDialog) return;'], ['app.ts', 'this.meshDialog?.close();']], '막음'],
  ['3D 파일 만들기·공유(559차)', '같은 단추·「취소」·✕·다른 파일', [['exportmesh.ts', 'if (!d?.source || this.maker || this.sharing) return;'], ['exportmesh.ts', 'if (this.maker !== maker) return;'], ['exportmesh.ts', 'if (this.el !== el) return;']], '막음'],
  // 유입 ⑤: 위챗 띠 조각을 받는 사이 파일을 열어도 띠는 숨은 처음 화면 카드에 들 뿐, 받는 사이 닫힌 띠(떼어짐)는 다시 놓지 않는다
  // 561차: 다른 문서를 열거나 다른 파일을 고르거나 끄면 워커를 끝내고, 늦은 결과는 그 워커의 것인지 보고 버린다
  ['앞 판과 견주기(조각 받기·새 해석 워커 — 561차)', '다른 파일 고르기·「취소」·다른 문서 열기', [['app.ts', 'if (!d || this.doc !== d) return;'], ['app.ts', 'd.compare?.stop();'], ['compareview.ts', 'if (this.client !== client) return;']], '막음'],
  // 563차: 다시 찾거나 끄거나 다른 문서를 열면 워커를 끝내고, 늦은 결과는 그 워커의 것인지 보고 버린다
  ['판 부품 찾기(조각 받기·새 해석 워커 — 563차)', '같은 단추 다시·범위 바꾸기·「취소」·다른 문서 열기', [['app.ts', 'if (this.doc !== d || d.plates) return;'], ['app.ts', 'old?.plates?.drop();'], ['platesview.ts', 'if (this.maker !== maker) return;']], '막음'],
  // 565차: 취소하거나 다시 찾거나 다른 문서를 열면 일감이 바뀌고, 늦은 몫은 제 일감이 아니면 그만둔다. 도는 동안 칸은 읽기 전용이고 저장 단추는 버린다
  ['앞 판의 부품과 견주기(새 해석 워커 — 572차)', '다른 파일 고르기·「견주기 취소」·다시 찾기·다른 문서 열기', [['versusview.ts', 'if (this.maker !== maker) return;'], ['platesview.ts', 'this.versus.set(null);']], '막음'],
  ['조립 그림(조각 받기·나눠 셈·사본 만들기·번호 놓기 — 589차)', '막대 끌기·접기·다시 찾기·재기 켜기·카메라 돌리기·다른 문서 열기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.apart) {'], ['apartview.ts', '() => turn === this.turn'], ['apartview.ts', 'if (this.raising) return this.raising;'], ['apartview.ts', '() => turn === this.looked && !!this.g']], '막음'],
  ['치수 도면(조각 받기·나눠 그리기·DXF 적기 — 590차)', '앞으로 볼 쪽 바꾸기·숨기기와 태그·접기·다시 찾기·다른 문서 열기·저장 단추 다시', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.sizes) {'], ['sizeview.ts', '() => turn === this.turn'], ['sizeview.ts', 'if (!got || !alive()) return false;'], ['sizeview.ts', 'if (text === undefined) return;']], '막음'],
  ['작업 묶음(조각 받기·쪽 만들기 — 591차)', '「취소」·접기·다시 찾기·다른 문서 열기·숨기기와 태그·고른 부품과 테이프·언어·카메라와 막대', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return;\n        const { draws,'], ['packview.ts', 'const alive = (): boolean => turn === this.turn;'], ['packview.ts', 'if (this.sign().some((x, i) => x !== sign[i])) {'], ['apartview.ts', 'const alive = (): boolean => turn === this.turn && this.raised;'], ['apartview.ts', 'if (!f || !looks || !alive()) {']], '막음'],
  ['가구 나누기(조각 받기·나눠 셈)와 가구마다의 쪽(592차)', '번호 고치기·안을 나누기·처음 나눈 대로·다시 찾기·다른 문서 열기·접기·볼 가구 바꾸기·재기 켜기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.furn) {'], ['furnview.ts', '() => turn === this.turn'], ['furnview.ts', 'if (!own || this.busy) return;'], ['packview.ts', 'if (this.busy && !this.waiting) {'], ['apartview.ts', 'if (this.lent) this.turn++;'], ['apartview.ts', 'const on = (): boolean => alive() && turn === this.turn;']], '막음'],
  ['이 파일에서 고친 것 되살리기와 적기(파일의 지문 기다리기·나눠 되살리기 — 593차)', '번호 고치기·돌리기 고르기·배치하기·이름표 인쇄·지우고 처음대로·되돌리기 다시·다시 찾기·다른 문서 열기', [['furnview.ts', 'await this.host.past?.furn.ready();\n      if (!alive()) return false;'], ['furnview.ts', 'if (ok && turn === this.turn) this.save(part());'], ['nestview.ts', 'if (this.list !== list || (form && !this.body?.isConnected) || this.job) return;'], ['barview.ts', 'if (this.list !== list || !this.body?.isConnected) return;'], ['nestview.ts', 'if (!this.turns.has(key)) this.turns.set(key, x[1]);'], ['labelview.ts', 'if (!form.isConnected) return; update(); print();'], ['platesview.ts', 'if (this.soon === soon) this.soon = null;']], '막음'],
  ['부품 번호를 이어 가고 적기(지문 기다리기·나눠 견주기 — 594차)', '「취소」·다시 찾기·다른 문서 열기·저장과 인쇄 거듭·견주기 취소', [['platesview.ts', 'if (this.found !== found) return;\n          this.naming = false;'], ['platesview.ts', '(await f.ready()) && this.list === list) f.pinParts();'], ['furnview.ts', 'if (!alive()) return false;\n        // 601차: 앞 판에서 잘랐다고 표시했으면 표시한 것만 자른 것이다\n'], ['furnview.ts', 'if (turn !== this.turn) return;\n        this.parts = parts ?? null;'], ['furnview.ts', 'if (!parts || turn !== this.turn) return;'], ['versusview.ts', 'await host.older?.(result);\n    if (this.maker !== maker) return;']], '막음'],
  ['새로 자를 것 견주기(나눠 셈 — 596차)', '이미 자른 개수 고치기·이름표 인쇄·가구 번호 고치기·지우고 처음대로·다시 찾기·다른 문서 열기', [['furnview.ts', 'const alive = (): boolean => at === this.asking;'], ['furnview.ts', 'if (x === undefined || !alive()) return;'], ['furnview.ts', 'this.redone = null;\n    this.asking++;']], '막음'],
  ['철물 목록(조각 받기·나눠 세기 — 596차)', '접기·다시 찾기·다른 문서 열기·가구 번호 고치기·작업 묶음 인쇄', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.goods) {'], ['goodsview.ts', 'if (turn !== this.turn) return false;\n      const aparts'], ['goodsview.ts', 'if (!made || turn !== this.turn) return false;'], ['packview.ts', 'if (!alive()) return;\n    if (!counted) {']], '막음'],
  // 600차: 견본을 읽는 동안 다른 견본을 고르거나 그만두면 차례가 지나 버리고, 다른 문서를 열어도 버린다
  ['업체의 견본 읽기(600차)', '다른 견본 고르기·서식 고치기·다시 찾기·다른 문서 열기', [['ordersample.ts', 'const b = new Uint8Array(await file.arrayBuffer());\n      if (turn !== this.turn) return null;'], ['orderview.ts', 'if (!why || turn !== this.turn) return;']], '막음'],
  // 600차: 도면을 그리는 동안은 고르는 칸을 쓸 수 없고, 단추가 취소로 바뀐다. 다른 문서를 열면 그 문서의 것을 멈춘다. 화면에 보이는 것이나 단면, 언어가 바뀌었으면 인쇄하지 않는다
  ['도면 한 벌(조각 받기·재기·그리기·음영 그림·DXF — 600차)', '「취소」·숨기기와 태그·단면·언어·다른 탭·다른 문서 열기', [['app.ts', 'if (this.doc !== d || d.sheets) return;'], ['app.ts', 'old?.sheets?.stop();'], ['sheetsview.ts', 'const alive = (): boolean => turn === this.turn;'], ['sheetsview.ts', 'if (this.sign() !== sign) {'], ['sheetsview.ts', 'if (!v || !alive()) return null;']], '막음'],
  // 604차: 값이나 경첩 쪽을 고치거나 목록 · 가구 · 철물이 바뀌면 차례(turn)가 지나 앞의 셈을 버린다. 인쇄할 그림을 만드는 동안 바뀌면 인쇄하지 않는다
  // 606차: 가구를 고치거나 철물을 달리 세거나 목록이 바뀌면 차례(turn)가 지나 모으던 것을 버리고 처음부터 모은다. 작업장 화면은 그사이 다른 것을 보거나 다른 문서를 열었으면 다시 그리지 않는다
  // 611차: 목록이나 가구가 바뀌면 차례(turn)가 지나 찾던 것과 세던 장수를 버린다. 묶음을 고치면 앞의 장수(costs)는 버려져 적히지 않는다
  ['나란한 문짝의 무늬 잇기(조각 받기·앞을 보는 판 찾기·나눌 데마다의 장수 — 611차)', '묶음 고치기·원판 값 고치기·가구 나누기 고치기·접기·다시 찾기·다른 문서 열기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.match) {'], ['matchview.ts', 'if (!got || !alive()) return;'], ['matchview.ts', 'const alive = (): boolean => turn === this.turn && this.costs === costs;'], ['matchview.ts', 'if (!alive() || !this.body?.isConnected) return;']], '막음'],
  // 620차: 칸을 고치거나 목록이 바뀌면 차례(turn)가 지나 셈하던 것을 버린다. 답은 다 셈한 다음 한꺼번에 바꾸므로 반쯤 된 답이 보이지 않는다
  ['공정 시간과 납기(조각 받기·부품 모으기·셈하기·표 내기 — 620차)', '칸 고치기·작업장에서 표시하기·접기·다시 찾기·다른 문서 열기', [['platesview.ts', "host.loaded('공정 시간과 납기');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['leadview.ts', 'if (!needs || !alive()) return null;'], ['leadview.ts', 'if (turn !== this.turn) return;\n      this.answer = x;']], '막음'],
  ['칠하기(조각 받기·칠할 면 셈하기·표 내기 — 622차)', '칸 고치기·접기·다시 찾기·다른 문서 열기', [['platesview.ts', "host.loaded('칠하기');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['paintview.ts', 'if (!alive()) return;\n      // 철물은 떼고 칠한다'], ['paintview.ts', 'if (!coats) return;\n      this.got = '], ['paintview.ts', 'if (!alive()) return;\n    this.tell();']], '막음'],
  ['문의 경첩과 쇼바(조각 받기·문을 찾고 셈하기·구멍의 틀 열기 — 623차)', '표와 무게 고치기·접기·여는 법 고르기·다시 찾기·다른 문서 열기', [['platesview.ts', "host.loaded('문의 경첩과 쇼바');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['hingeview.ts', 'if (!alive()) return;\n      this.model ??= '], ['hingeview.ts', 'if (!alive() || !model) return;'], ['hingeview.ts', 'if (!alive()) return;\n      this.got = got ?? null;'], ['hingeview.ts', 'if (!alive()) return;\n    this.busy = false;']], '막음'],
  ['라우터 프로그램(조각 받기 · 짓기 — 624차)', '값 고치기 · 접기 · 다시 배치하기 · 다른 문서 열기', [['nestview.ts', 'if (own.isConnected || !this.body) this.router.render(own);'], ['routeview.ts', 'if (!alive() || !programs) return;'], ['routeview.ts', 'if (!alive()) return;\n      this.failed = true;']], '막음'],
  ['상판을 나누고 잇기(조각 받기·상판 찾기·자리 찾기·나눈 가구 짓기 — 627차)', '한도와 이음 고치기·접기·다시 찾기·다른 문서 열기·거듭 누르기', [['platesview.ts', "host.loaded('상판을 나누고 잇기');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['topview.ts', 'if (!alive() || !model) return;'], ['topview.ts', 'if (!alive() || !got) return;'], ['topview.ts', 'if (this.busy || !this.model) return false;'], ['topview.ts', "if (!alive()) return false;\n      this.busy = '';"]], '막음'],
    ['콘센트와 전선 구멍(조각 받기·판 찾기·구멍을 낸 가구 짓기 — 625차)', '칸 고치기·접기·다시 찾기·다른 문서 열기·거듭 누르기', [['platesview.ts', "host.loaded('콘센트와 전선 구멍');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['holeview.ts', 'if (!alive() || !model) return;'], ['holeview.ts', 'if (this.busy || !this.model) return false;'], ['holeview.ts', "if (!alive()) return false;\n      this.busy = '';"]], '막음'],
  ['고친 가구를 차례로 짓기(기억을 적기 · 조각 받기 · 고침마다 짓고 열기 — 628차)', '처음 모형으로 돌아가기·다른 고침을 고치거나 빼기·다시 찾기·다른 문서 열기', [['platesview.ts', 'if (!(await this.furn?.ready()) || turn !== this.links) return;'], ['platesview.ts', 'const ok = !!tool && (await tool.redo()) && !!(await this.opening);\n      if (turn !== this.links) return;'], ['platesview.ts', '(after !== undefined && links !== this.links)) { view.drop(); return false; }']], '막음'],
  ['벽에 다는 장의 고정(조각 받기·벽 찾기·셈하기·DXF 짓기 — 631차)', '표와 각재, 무게 고치기·접기·벽을 다시 재기·다시 찾기·다른 문서 열기', [['platesview.ts', "host.loaded('벽에 다는 장의 고정');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['hangview.ts', 'if (!alive() || !model) return;'], ['hangview.ts', 'if (!alive() || !got) return;'], ['hangview.ts', 'if (!alive()) return;\n    this.busy = false;'], ['hangview.ts', 'if (out === undefined) return;'], ['resizeview.ts', 'if (turn !== this.turn) return false;']], '막음'],
  ['이어진 장의 폭 나누기(조각 받기·줄 읽기·폭을 나눈 가구 짓기 — 634차)', '폭과 구멍의 자리 고치기·다른 줄 고르기·접기·다시 찾기·다른 문서 열기·거듭 누르기', [['platesview.ts', "host.loaded('이어진 장의 폭 나누기');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['rowview.ts', 'const ok = await installs?.ready();\n      if (!alive()) return;'], ['rowview.ts', 'if (!alive() || !rows) return;'], ['rowview.ts', "if (!alive()) return null;\n      this.busy = '';"], ['rowview.ts', 'if (turn !== this.turn) return false;']], '막음'],
  ['앞판의 줄과 틈 맞추기(조각 받기·앞판 읽기·맞춘 가구 짓기 — 636차)', '틈과 맞출 장 고치기·줄 켜고 끄기·접기·다시 찾기·다른 문서 열기·거듭 누르기', [['platesview.ts', "host.loaded('앞판의 줄과 틈 맞추기');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['frontview.ts', 'if (!alive() || !drawn) return;'], ['frontview.ts', 'if (!alive() || !walls) return;'], ['frontview.ts', "if (!alive()) return null;\n      this.busy = '';"], ['frontview.ts', 'if (turn !== this.turn) return false;']], '막음'],
  ['장 안의 선반 · 서랍 · 칸막이(조각 받기·장 읽기·바꾼 장 짓기 — 638차)', '선반의 높이 고치기·더하기·빼기·칸막이 옮기기·가구 고르기·접기·다시 찾기·다른 문서 열기·거듭 누르기', [['platesview.ts', "host.loaded('장 안의 선반 · 서랍 · 칸막이');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['insideview.ts', 'if (!alive() || !drawn) return;'], ['insideview.ts', "if (!alive()) return;\n        if ('why' in got)"], ['insideview.ts', "if (!alive()) return null;\n      this.busy = '';"], ['insideview.ts', 'if (turn !== this.turn) return false;']], '막음'],
  ['짠 문의 홈과 장부(조각 받기·문 읽기·홈을 넣은 가구 짓기 — 637차)', '홈의 깊이와 여유 고치기·문 켜고 끄기·접기·다시 찾기·다른 문서 열기·거듭 누르기', [['platesview.ts', "host.loaded('짠 문의 홈과 장부');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['doorview.ts', 'if (!alive() || !drawn) return;'], ['doorview.ts', 'if (!alive() || !walls) return;'], ['doorview.ts', "if (!alive()) return null;\n      this.busy = '';"], ['doorview.ts', 'if (turn !== this.turn) return false;']], '막음'],
  ['SketchUp으로 되돌리기(조각 받기·가구를 나누기·파일 만들기 — 635차)', '처음 모형으로 돌아가기·다른 고침을 고치기·다시 찾기·다른 문서 열기·거듭 누르기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this || this.inner !== inner) return;'], ['platesview.ts', 'if (!furn || this.inner !== inner) return;'], ['backview.ts', 'if (this.busy) return;'], ['backview.ts', 'if (this.gone) return;']], '막음'],
  ['위에서 놓는 인덕션과 개수대(조각 받기·셈하기·구멍을 낸 가구 짓기 — 633차)', '표와 자리 고치기·접기·다시 찾기·다른 문서 열기·거듭 누르기', [['platesview.ts', "host.loaded('위에서 놓는 인덕션과 개수대');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['dropview.ts', 'const counted = !!(await goods?.ready());\n      if (!alive()) return;'], ['dropview.ts', 'if (!alive() || !model) return;'], ['dropview.ts', 'if (!alive() || !got) return;'], ['dropview.ts', "if (!alive()) return false;\n      this.busy = '';"], ['dropview.ts', 'if (!alive()) return false;\n          if (no) this.failed = no;']], '막음'],
  ['가구 속의 조명(조각 받기·셈하기·홈과 구멍을 낸 가구 짓기 — 632차)', '표와 자리 고치기·접기·다시 찾기·다른 문서 열기·거듭 누르기', [['platesview.ts', "host.loaded('가구 속의 조명');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['lightview.ts', 'const counted = !!(await goods?.ready());\n      if (!alive()) return;'], ['lightview.ts', 'if (!alive() || !model) return;'], ['lightview.ts', 'if (!alive() || !got) return;'], ['lightview.ts', "if (!alive()) return false;\n      this.busy = '';"], ['lightview.ts', 'if (!alive()) return false;\n          if (no) this.failed = no;']], '막음'],
  ['가전이 들어갈 자리(조각 받기·칸 찾기·가전마다 놓아 보기·표 읽기 — 630차)', '표와 칸 고치기·접기·벽을 다시 재기·다시 찾기·다른 문서 열기', [['platesview.ts', "host.loaded('가전이 들어갈 자리');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['nicheview.ts', 'if (!alive() || !model) return;'], ['nicheview.ts', 'if (!alive() || !this.cells) return;'], ['nicheview.ts', 'if (!alive()) return;\n    this.busy = false;'], ['nicheview.ts', 'if (turn !== this.turn && !this.opened) return;'], ['fitview.ts', 'if (!alive() || !(await installs?.ready()) || !alive() || !installs!.placed) return null;']], '막음'],
  ['서랍과 레일(조각 받기·서랍을 찾고 셈하기 — 625차)', '표와 무게 고치기·접기·여는 법 고르기·다시 찾기·다른 문서 열기', [['platesview.ts', "host.loaded('서랍과 레일');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['railview.ts', 'if (!alive() || !model) return;'], ['railview.ts', 'if (!alive()) return;\n      this.got = got ?? null;'], ['railview.ts', 'if (!alive()) return;\n    this.busy = false;']], '막음'],
  ['가구마다 확인(조각 받기·화면마다의 답 모으기·누른 줄로 가기 — 626차)', '값 고치기·접기·다시 찾기·다른 문서 열기·가구 나누기 고치기', [['platesview.ts', "host.loaded('가구마다 확인');\n    if (host.doc() !== d || d.plates !== this) return null;"], ['surveyview.ts', 'if (!alive()) return;\n        this.parts.set(job, got);'], ['surveyview.ts', 'if (this.busy) this.again = true;'], ['fitview.ts', 'if (!got || !alive()) return null;'], ['checkjob.ts', 'if (model && alive()) made.set(furn, ']], '막음'],
  ['부품 하나만 다시 만들기(조각 받기·장부와 철물 읽기 — 621차)', '작업장 닫기·다른 부품 열기·다시 찾기·다른 문서 열기', [['platesview.ts', "host.loaded('다시 만들기');\n    const print"], ['shopview.ts', 'if (!view || !this.box || this.list !== list) return;'], ['remakeview.ts', 'if (this.open !== open) return;\n      this.ledger = ledger;']], '막음'],
  // 610차: 조각과 철물을 받는 동안 다른 문서를 열면 그만둔다. 장부는 고칠 때마다 적힌 것을 다시 읽어 고치므로, 파일을 읽는 동안 이 창이나 다른 창에서 적은 줄이 사라지지 않는다. 엑셀 파일을 만드는 동안 다시 누르면 아무 일 없다
  ['가진 재료와 발주(조각 받기·모은 현장인지 보기·장부 CSV와 장부 파일 읽기·엑셀 파일 만들기 — 610차)', '접기·다시 찾기·다른 문서 열기·장부 고치기·거듭 누르기·장부를 고치는 다른 창', [['platesview.ts', 'if (!(await furn.ready()) || host.doc() !== d || d.plates !== this) return null;'], ['platesview.ts', 'if (this.host.doc() !== this.d || this.d.plates !== this) return;\n      this.stocking = true;'], ['stockstore.ts', 'const book = session ?? got?.book ?? emptyStock();\n  edit(book);'], ['stockview.ts', 'if (this.busy) return;']], '막음'],
  // 609차: 다시 고르거나 접거나 다른 문서를 열면 차례(turn)가 지나 읽던 것을 버린다. 읽는 동안에는 단추를 끈다. 모음은 문서를 바꿔 열어도 이 창에 남으므로 저마다의 파일의 기억을 적기 바로 앞에 다시 읽는다. 거듭 적으면 마지막 것만 남는다
  // 615차: 목록이나 가구가 바뀌거나 다른 문서를 열면 차례(turn)가 지나 셈하던 것과 찍던 그림을 버린다. 셈하는 동안에는 칸과 단추를 끈다. 그림을 받는 사이에 친 제목은 치는 대로 담겨 다시 그려도 남는다
  ['마감 바꿔 보기와 제안서(조각 받기·갈래 찾기·새 해석 워커에서 다시 칠하기·안마다의 셈·나란히 세우기·그림과 인쇄 — 615차)', '안과 갈래 고치기·거듭 누르기·접기·다시 찾기·다른 문서 열기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.finish) {'], ['finishview.ts', 'if (!alive()) return;\n      let done = 1;'], ['finishview.ts', "if (!g || this.mode !== 'side') return;"], ['finishview.ts', 'if (turn !== this.turn) return;\n    this.busy = '], ['proposalview.ts', 'if (!blob || turn !== this.turn) return;'], ['proposalview.ts', 'if (!alive()) return;\n      // PDF의 이름에']], '막음'],
  // 616차: 칸을 고치면 문을 열어 보던 셈을 버리고 다시 한다. 짓는 동안에는 칸과 단추를 끈다. 읽던 파일은 그사이 다른 벽으로 옮겼으면 넣지 않는다
  // 617차: 보관하거나 짓는 동안에는 칸과 단추를 끈다. 다시 찾거나 접으면 차례가 지나 답을 버린다. 지은 부엌은 처음 물음(RunAsk)을 쥐어, 그사이 보관함을 고쳐도 같은 부엌에서 마감과 벽 맞추기를 한다
  ['우리 장으로 벽 채우기(조각 받기·가구의 크기 재기·보관함 읽기와 쓰기·새 해석 워커에서 옮기고 짓기·보관함 파일 읽기 — 617차)', '칸 고치기·다른 가구 고르기·거듭 누르기·접기·다시 찾기·다른 문서 열기', [['runview.ts', 'await this.measuring;\n    const { form } = this;\n    if (!form || this.busy || !this.cabs) return;'], ['runview.ts', 'if (!alive()) return;\n      this.busy = \'\';'], ['runview.ts', 'if (turn !== this.turn || !unit) return this.draw();'], ['platesview.ts', "if (inner?.kind === 'run' && !inner.view.aparting) await inner.view.toggleApart();"]], '막음'],
  ['현장 벽에 맞추기(조각 받기·설치도와 철물을 잴 때까지·가구와 벽 모으기·문 열어 보기·새 해석 워커에서 짓기·잰 벽의 파일 읽기 — 616차)', '칸 고치기·다른 벽 고르기·거듭 누르기·접기·다시 찾기·다른 문서 열기', [['fitview.ts', 'if (!got || !alive()) return;\n        this.seen.set(k, got);'], ['fitview.ts', 'if (!alive()) return false;\n      this.busy = false;'], ['fitview.ts', 'if (here !== this.here || !here) return;'], ['finishview.ts', 'if (this.list !== list || !this.paints.includes(x)) return;']], '막음'],
  // 614차: 크기를 고치거나 가구를 바꾸거나 목록이 바뀌면 차례(turn)가 지나 앞의 짓기를 버린다. 보고 있던 지은 가구는 다시 찾거나 문서를 닫으면 함께 버린다
  ['크기를 바꾼 가구(조각 받기·지금 크기 재기·새 해석 워커에서 짓기·벌마다 짓기·표 읽기 — 614차)', '다른 가구 고르기·크기와 자리 고치기·처음으로·접기·다시 찾기·다른 문서 열기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.resizer) {'], ['resizeview.ts', 'if (!alive()) return;\n    this.busy = '], ['resizeview.ts', 'if (turn !== this.turn) return;\n    this.results.clear();']], '막음'],
  ['여러 현장 함께 재단(조각 받기·적어 둔 모음 읽기·다른 SKP 읽기·저마다의 파일의 기억·인쇄 — 609차)', '다른 파일 더 고르기·접기·다시 찾기·다른 문서 열기·거듭 표시하기·같은 파일을 연 다른 창', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n      this.pool ??= new m.PoolView('], ['poolview.ts', 'if (!alive()) return;\n        this.busy = '], ['poolview.ts', 'if (turn !== this.turn) return;\n    if (!job)'], ['poolstore.ts', 'if (!idle) return line;']], '막음'],
  ['설치도(조각 받기·가구를 나눌 때까지·재기·그림·인쇄·작업장 화면의 설치할 것 — 608차)', '문의 크기와 무엇으로 볼지 고치기·차례 옮기기·가구 나누기 고치기·접기·다시 찾기·다른 문서 열기·작업장에서 다른 것 보기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.installs) {'], ['installview.ts', 'if (!world || !alive()) return false;'], ['installview.ts', 'if (!got || !live()) return null;'], ['installview.ts', 'if (!got) return;'], ['shopview.ts', 'if (this.list !== list || !this.putting) return;']], '막음'],
  ['포장과 출고(조각 받기·가구와 철물을 셀 때까지·크기와 무게 모으기·작업장 화면의 묶음 — 606차)', '밀도와 한계 고치기·따로 쌀 것 고르기·가구 나누기 고치기·접기·다시 찾기·다른 문서 열기·작업장에서 다른 것 보기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.loads) {'], ['loadview.ts', 'if (!alive()) return false;'], ['loadview.ts', 'if (!alive() || !list) return false;'], ['loadview.ts', 'if (!world || !alive()) return false;'], ['shopview.ts', 'if (this.list !== list || !this.packing) return;']], '막음'],
  // 605차: 가구를 고치거나 목록이 바뀌면 차례(turn)가 지나 앞의 셈을 버린다. 견적서를 만드는 동안 칸을 고치거나 재료비가 달라지면 인쇄하지 않고 그렇다고 말한다
  ['견적서(조각 받기·가구와 철물과 재료비를 셀 때까지·만들기·장면 그림·로고 — 605차)', '값과 이름 고치기·재료의 값 고치기·가구 나누기 고치기·접기·다시 찾기·다른 문서 열기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.quote) {'], ['quoteview.ts', 'if (!alive() || !this.list) return;'], ['quoteview.ts', 'if (!got || !alive()) return;'], ['quoteview.ts', 'if (this.sign() !== sign || this.shares !== shares) {'], ['quoteview.ts', 'if (turn !== this.turn) return;']], '막음'],
  ['만들기 전 점검(조각 받기·가구와 철물을 셀 때까지·점검·인쇄 — 604차)', '값 고치기·경첩 쪽 고르기·가구 나누기 고치기·접기·다시 찾기·다른 문서 열기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.checks) {'], ['checkview.ts', 'if (!alive() || !this.list) return;'], ['checkview.ts', 'if (!got || !alive()) return;'], ['checkview.ts', 'if (svg === undefined) return null;'], ['checkview.ts', 'while (this.opened && this.list === list) {']], '막음'],
  // 603차: 목록이나 가구, 세는 철물이 바뀌면 차례(turn)가 지나 셈과 그림을 버리고 처음부터 다시 한다. 단계를 고치면 옛 목록에 그리던 그림은 떼어 낸 칸에 들어가 보이지 않는다. 작업장은 그사이 닫거나 다른 보기로 옮기면 버린다
  ['조립 설명서(조각 받기·가구와 철물을 셀 때까지·차례 정하기·그림·인쇄 — 603차)', '단계 고치기·다른 가구 고르기·가구 나누기 고치기·다시 찾기·다른 문서 열기·작업장 닫기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.steps) {'], ['stepview.ts', 'if (!(await this.sorts(alive)) || !this.list) return null;'], ['stepview.ts', 'alive() && ol.isConnected ? job() : undefined'], ['stepview.ts', 'if (!alive()) return;\n        if (page) pages.push(page);'], ['shopview.ts', "if (this.list !== list || !this.box || this.tab !== 'unit') return;"]], '막음'],
  // 601차: 다시 찾거나 다른 문서를 열면 상자를 닫고 화면 켜 두기를 놓는다. 앉히는 동안 닫으면 배치는 남고 화면만 다시 그리지 않는다. 표시는 적기 바로 앞에 다시 읽어 다른 창이 적은 것을 잃지 않는다
  ['이름표의 QR 읽기(카메라 켜기·읽는 사이의 쉼·사진 읽기 — 619차)', '카메라 다시 켜기·사진 고르기·번호 치기·읽는 자리나 작업장 닫기·다른 문서 열기', [['scan.ts', 'if (this.gone) return;\n    const type'], ['scan.ts', 'if (!alive()) return stream.getTracks().forEach((t) => t.stop());'], ['scan.ts', 'if (!alive()) return;\n      if (texts.length) {'], ['scan.ts', 'if (this.gone || turn !== this.turn) return;'], ['labelview.ts', 'await this.want(); if (form.isConnected) update();'], ['shopview.ts', 'if (!(await this.furn.ready()) || !this.list) return;\n    const x = this.listNow();']], '막음'],
  ['작업장 화면(조각 받기·가구를 나눌 때까지·앉히기·표시 파일 읽기·화면 켜 두기 — 601차)', '닫기·거듭 누르기·3D 보기·다시 찾기·다른 문서 열기·같은 파일을 연 다른 창', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.shop) {'], ['shopview.ts', 'if (!(await this.furn.ready()) || !this.list || this.box) return;'], ['shopview.ts', 'if (this.busy) return;\n    const source = this.source(kind);'], ['shopview.ts', 'const ok = await (fill ? source.refill(fill) : source.begin());\n    this.busy = false;\n    [this.redo, this.state] = [false, null];\n    if (!this.box) return;'], ['shopview.ts', 'if (this.list !== now) return;'], ['shopview.ts', 'if (!this.box && !this.float) return void lock?.release().catch(() => {});'], ['shopview.ts', 'const { done, marks, pieces } = this.load(true);'], ['furnview.ts', "const { turn, list, prints, some, cut } = this;"]], '막음'],
  // 599차: 다시 찾거나 다른 문서를 열면 차례(turn)가 지나 버린다. 엑셀 파일을 만드는 동안 한 번 더 눌러도 하나만 만들고, 그사이 고친 서식은 만들기 시작한 때의 표에 들지 않는다
  ['재단 의뢰표(조각 받기·엑셀 파일 만들기·서식 파일 읽기·복사·가구를 나눌 때까지 — 599차)', '접기·서식 고치기·거듭 누르기·다시 찾기·다른 문서 열기', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return;\n        if (!this.orders) {'], ['orderview.ts', 'if (this.busy) return;'], ['orderview.ts', 'const blob = await this.xlsx();\n      if (turn !== this.turn) return;'], ['orderview.ts', 'if (turn !== this.turn) return;\n    if (got) this.add('], ['orderview.ts', 'if (turn === this.turn) this.regroup();']], '막음'],
  // 598차: 다시 찾거나 다른 문서를 열면 차례(turn)가 지나 버린다. 값 파일은 읽은 다음에 그때의 값에 더하므로 그사이 넣은 값이 사라지지 않는다
  ['재료비 셈(조각 받기·철물 세기·값 파일 읽기 — 598차)', '접기·값 넣기·다시 찾기·다른 문서 열기·값 파일 하나 더 고르기·작업 묶음 인쇄', [['platesview.ts', 'if (host.doc() !== d || d.plates !== this) return null;\n    if (!this.cost) {'], ['costview.ts', 'const ok = !!(await this.goods?.ready());\n    if (turn !== this.turn) return;'], ['costview.ts', 'if (turn !== this.turn) return;\n    const { currency, prices } = loadBook(safeStorage());'], ['packview.ts', '.host.lights())?.ready();\n    this.waiting = false;\n    if (!alive()) return;']], '막음'],
  // 597차: 거듭 고르면 고른 차례로 적고 그때마다 목록을 다시 빼며, 앞의 것은 차례(turn)가 지나 버린다. 다시 찾거나 다른 문서를 열면 찾은 목록이 달라 그만둔다
  ['철물의 조각 빼기(고른 것 적기·번호 다시 정하기 — 597차)', '거듭 고르기·지우고 처음대로·되돌리기·다시 찾기·다른 문서 열기·저장', [['platesview.ts', 'if (this.found !== found || !furn.retrim('], ['platesview.ts', 'await furn.ready();\n    if (this.found !== found) return;'], ['platesview.ts', 'if (this.next !== undefined) this.take(this.next);\n    const { list } = this;'], ['furnview.ts', 'const alive = (): boolean => turn === this.turn;']], '막음'],
  ['엣지를 더한 판 부품 DXF 쓰기(나눠 적기 — 574차)', '저장 단추 다시·다시 찾기·다른 문서 열기', [['platesview.ts', 'if (this.saving) return;'], ['platesview.ts', 'while (this.list === list) {'], ['platesview.ts', 'if (!made) return;']], '막음'],
  ['원판에 앉히기·배치 DXF 쓰기(나눠 셈 — 565차)', '「취소」·다시 찾기·묶음 접기·다른 문서 열기·저장 단추 다시', [['nestview.ts', 'if (this.job !== job) return null;'], ['nestview.ts', 'if (this.job) return;'], ['nestview.ts', 'if (dxf === null) return;'], ['platesview.ts', 'this.nest.set(null);']], '막음'],
  ['위챗 알림 띠 조각(유입 ⑤)', '파일 열기·언어 바꾸기·띠 닫기', [['app.ts', 'if (!m || !card || (old && !old.isConnected)) return;']], '해 없음'],
  ['다른 사이트 확인 창(고르기를 기다림 — 유입 ④-1)', '「주소로 열기」·끌어 놓기·파일 고르기', [['app.ts', 'const ok = await new Promise<boolean>((done) => (this.urlDialog = confirmRemoteOpen(document.body, req.host, req.url, done)));'], ['app.ts', 'if (this.urlDialog) return;']], '판단'],
  ['카메라 옮기기(flyTo)', '다른 움직임·다른 파일', [['app.ts', 'if (id !== this.flight) return;']], '막음'],
  ['그림 저장 창 처음 열기(조각)', '같은 단추 다시(닫으려는 뜻)·다른 파일', [['app.ts', '} else if (!this.exportLoading && this.stageEl) {'], ['app.ts', 'if (this.viewer && this.doc) this.savePng();']], '판단'],
  ['그림 저장·공유·인쇄(run)', '같은 단추·다른 단추·✕·다른 파일', [['exporter.ts', 'if (!c || this.busy) return;'], ['exporter.ts', 'if (this.el !== own) return;'], ['exporter.ts', 'if (this.el === own) this.host.notify(e);']], '고침'],
  ['단축키 창(조각)', '? 다시·Esc·다른 파일', [['app.ts', 'if (this.shortcutsClose || this.shortcutsLoading) return;']], '판단'],
  ['최근 문서 다시 그리기', '✕·다른 열기(또 그림)', [['app.ts', 'const back = keepRowFocus(this.recentCard, this.recentList']], '막음'],
  ['최근 문서 지우기(되돌리기 알림)', '✕ 두 번·파일 열기', [['app.ts', 'ev.detail < 2 && void this.dropRecent(e.id)']], '판단'],
  // 364차: 「모두 지우기」가 되돌릴 바이트를 쥐는 사이 새로 저장된·다시 연 문서·새 공유 사본까지 통째로 지우던 것 — 누를 때 모습만 지움(clearall364)
  ['최근 문서 「모두 지우기」 쥐는 사이', '파일 열기·다른 탭 넣기·공유 받기', [['app.ts', 'await (id ? r.remove(id) : r.clearSeen(seen));'], ['recent.ts', 'if (!was.has(k) && !seen.keys.includes(k)) keep.add(k);']], '고침'],
  ['최근 문서 남기기', '다른 파일 열기', [['app.ts', 'if (await this.recent.add(name, file)) await this.refreshRecent();']], '막음'],
  // 378차: 브라우저가 닫은 연결을 버리고 다시 여는 사이 함께 만난 다른 부름 — 같은 약속일 때만 버려 먼저 다시 연 연결을 함께 씀(idbclose378)
  ['최근 문서 저장소 닫힌 연결 다시 열기', '함께 만난 다른 부름(먼저 다시 엶)', [['recent.ts', 'if (db === held) db = null;']], '고침'],
  ['언어 바꾸기(사전 받기)', '다른 언어(앞서 받지 못한 언어의 다시 시도)', [['i18n.ts', 'if (mine !== turn) return;'], ['i18n.ts', 'if (mine === turn) fail(next, e);']], '막음'],
  ['탭 몸통 조각(구성·선택·정보)', '패널 닫기·다른 탭·다른 파일', [['panel.ts', 'if (tabs || this.tabsWait || this.tabsFail > 0) return;'], ['panel.ts', "if (this.doc && this.doc.panelTab !== 'tags') this.render(true);"]], '막음'],
  ['속성 사전 칸 조각', '다른 고르기·탭·파일(몸통을 다시 그림)', [['infotab.ts', 'slot.replaceWith(']], '막음'],
  ['속성 「전체 값 보기」', '다른 고르기·패널 닫기', [['attrview.ts', 'more.disabled = true;'], ['attrview.ts', 'more.replaceWith(box);']], '막음'],
  ['파일 지문으로 안내 되살리기', '다른 파일 열기', [['measure.ts', 'if (ticket === this.fileTicket && b && !this.disposed) this.adoptFile(digestHex(b));']], '막음'],
  ['무늬 다시 손질 결과(워커·화면)', '다른 파일·또 잃음', [['release.ts', 'if (this.job !== job || this.src !== src || !this.shows(src)) return dropResult(res);'], ['release.ts', '(res) => (stopped ? dropResult(res) : resolve(res)),'], ['release.ts', 'w.onerror = w.onmessageerror = null;']], '막음'],
  ['무늬 다시 주기(apply·giveRaw)', '다른 파일·또 잃었다 되찾음', [['release.ts', 'if (round === this.round) this.partDone(src, textures);'], ['release.ts', 'const live = (): boolean => this.gen === gen && this.src === src && this.shows(src);'], ['release.ts', 'if (this.raw !== run) return;']], '막음'],
];

describe('341차 (가) 겹치는 일 표(소스 글)', () => {
  it('기다림 줄은 표의 파일·수 그대로(986줄 71파일 — 640차 +3·639차 +1·638차 +17·637차 +15·636차 +19·635차 +6·634차 +19·633차 +34·632차 +15·631차 +30·630차 +43·629차 +2·628차 +14·627차 +14·626차 +39·625차 +26·624차 +3·623차 +19·622차 +14·621차 +9·620차 +18·619차 +15·618차 +9·617차 +37·616차 +26·615차 +36·614차 +33·613차 +11·612차 +2·611차 +12·610차 +14·609차 +40·608차 +31·607차 +1·606차 +11·605차 +22·604차 +9·603차 +20·602차 +2·601차 +18·600차 +12·599차 +6·598차 +8·597차 +9·596차 +7·595차 +1·594차 +13·593차 +9·592차 +21·591차 +15·590차 +4·589차 +9·574차 +2·572차 +1·565차 +3·563차 +2· 364차 +6·378차 +2·유입 ④-1 +6·④-2 +3·⑤ +1·484차 +4·485차 +1·558차 +1·559차 +3·561차 +6), 자리 70마다 막는 꼴 글이 있고, 워커 오류 둘레는 「지금 워커가 있을 때만」 버리는 꼴이 아니다', () => {
    const bad: string[] = [];
    const got: Record<string, number> = {};
    for (const f of readdirSync(resolve(SRC, 'app')).filter((x) => x.endsWith('.ts'))) {
      const n = read(`app/${f}`)
        .split('\n')
        .filter((l) => WAIT.test(l) && !isComment(l)).length;
      if (n) got[f] = n;
    }
    for (const k of new Set([...Object.keys(got), ...Object.keys(WAITS)]))
      if (got[k] !== WAITS[k]) bad.push(`기다림 줄 ${k}: ${got[k] ?? 0} — 표 ${WAITS[k] ?? 0}(새 자리면 사이에 다른 일을 할 수 있는지·막는 꼴을 정해 표에)`);
    const total = Object.values(WAITS).reduce((s, n) => s + n, 0);
    see(bad, `기다림 줄 합 ${total} — 986`, total === 986);
    see(bad, `자리 ${SITES.length} — 89`, SITES.length === 89);
    for (const [what, , guards] of SITES) for (const [f, text] of guards) see(bad, `${what}: ${f}에 「${text}」 없음`, read(`app/${f}`).includes(text));
    const count = (v: Verdict): number => SITES.filter((s) => s[3] === v).length;
    see(bad, `판정 셈 막음·해 없음·고침·판단 ${[count('막음'), count('해 없음'), count('고침'), count('판단')]} — 76,5,4,4`, JSON.stringify([count('막음'), count('해 없음'), count('고침'), count('판단')]) === '[76,5,4,4]');
    // NC 327차 꼴: 「지금 워커가 있을 때만」 버리면 끈 뒤·새 워커가 서기 전의 늦은 사건이 샌다 — src 어디에도 없어야
    for (const f of readdirSync(resolve(SRC, 'app')).filter((x) => x.endsWith('.ts'))) see(bad, `${f}: this.worker && this.worker !== 꼴`, !/this\.worker && this\.worker !==/.test(read(`app/${f}`)));
    // 해석 워커 오류 처리기는 첫 줄(preventDefault) 바로 뒤에 워커 같음 확인 — 그 뒤에만 기다리던 요청을 오류로
    const client = read('app/client.ts');
    see(bad, 'client.ts 해석 워커 오류 처리기 머리 꼴', /w\.onerror = w\.onmessageerror = \(ev: Event\) => \{\n\s*ev\.preventDefault\(\);\n(?:\s*\/\/.*\n)*\s*if \(this\.worker !== w\) return;\n/.test(client));
    // 그림 저장 run: 닫은 상자의 일은 성공(내보내기)도 실패(알림)도 알리지 않는다
    see(bad, 'exporter.ts 실패 길 꼴', /\} catch \(e\) \{\n\s*status\.textContent = '';\n(?:\s*\/\/.*\n)*\s*if \(this\.el === own\) this\.host\.notify\(e\);\n/.test(read('app/exporter.ts')));
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });
});

// ───────────────────────── (나) 실제 앱 ─────────────────────────

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(열기의 「한 프레임 쉼」을 시험이 돌린다) */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
}
/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지(그림 틀도 돌림), 마감 5초(공용 규칙 13번) */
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
/** 조건이 설 때까지(그림 틀을 돌리며, 마감 5초) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}
const deferred = (): { promise: Promise<void>; resolve: () => void } => {
  let done: () => void = () => undefined;
  const promise = new Promise<void>((r) => (done = r));
  return { promise, resolve: () => done() };
};

/** 워커 쪽 답은 요청 id로 그 요청을 넘긴 흉내 워커에 */
const route = new Map<number, FakeWorker>();
/** 워커 쪽 self 흉내(해석 워커 모듈이 맨 위에서 const ctx = self로 쥔다) */
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  onmessageerror: null as unknown,
  postMessage(data: unknown): void {
    const w = route.get((data as { id?: number }).id ?? -1);
    if (w) setTimeout(() => w.deliver(data), 0);
  },
  addEventListener: (): void => undefined,
};
/** 다음 열기 요청을 해석 워커가 쥔다(시험이 풀 때까지 답하지 않음 — 오래 걸리는 해석) */
let nextHold = false;
/** 해석 워커 흉내(같은 스레드 — 실제 해석 워커 모듈). 끈 뒤에도 답·사건을 넣는다(late — 앱이 버려야 한다). 지문·풀기 워커는 만들지 못한다 */
class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  terminated = false;
  /** 끈 뒤에 넣은 답 수 */
  late = 0;
  readonly held: unknown[] = [];
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    FakeWorker.all.push(this);
  }
  /** 받은 열기 요청 수(모든 흉내 워커) */
  static opens = 0;
  postMessage(data: unknown): void {
    if (this.terminated) return;
    if ((data as { type?: string }).type === 'open') FakeWorker.opens++;
    if ((data as { type?: string }).type === 'open' && nextHold) {
      nextHold = false;
      return void this.held.push(data);
    }
    // 쥔 요청 뒤의 알림(놓기 조각 — defer)도 차례대로 쥔다
    if (this.held.length) return void this.held.push(data);
    this.forward(data);
  }
  private forward(data: unknown): void {
    const id = (data as { id?: number }).id;
    if (typeof id === 'number') route.set(id, this);
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  /** 쥔 요청을 실제 해석 워커 모듈로(끈 뒤면 그 답은 늦은 답) */
  release(): void {
    for (const d of this.held.splice(0)) this.forward(d);
  }
  deliver(data: unknown): void {
    if (this.terminated) this.late++;
    this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.terminated = true;
  }
  /** 늦은 오류 사건 둘(응답 없이 죽음·메시지를 풀지 못함 — 브라우저는 둘을 함께 보낼 수 있다) */
  fail(): void {
    this.onerror?.(new ErrorEvent('error', { message: '', cancelable: true }));
    this.onmessageerror?.(new MessageEvent('messageerror'));
  }
}
const holder = (): FakeWorker | undefined => FakeWorker.all.find((w) => w.held.length > 0 && !w.terminated);

/** 최근 문서 저장소 흉내(jsdom에 IndexedDB가 없다 — reentry261 꼴) */
class MemBackend {
  rows = new Map<string, RecentEntry>();
  bytes = new Map<string, Blob>();
  async entries(): Promise<RecentEntry[]> {
    return [...this.rows.values()].map((e) => ({ ...e }));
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

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: { name: string; panelTab: string } | null;
  viewer: ({ dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  panelOpen: boolean;
  panel: { el: HTMLElement; body: HTMLElement; doc: unknown };
  exportDialog: { isOpen: boolean } | null;
  recent: unknown;
  els: { busy: HTMLElement; notice: HTMLElement; panelBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<boolean>;
  openUrl(url: string, name?: string): Promise<void>;
  setPanelOpen(on: boolean): void;
  closeNotice(): void;
  loadFailed(name: string, retry: () => unknown, error: unknown, key?: string): void;
}

const SAMPLE = sampleSkpBytes();
const JA = JSON.parse(readFileSync(resolve(__dirname, '../../site/locales/ja.json'), 'utf8')) as Record<string, string>;
/** 탭 몸통 조각(infotab)을 시험이 풀 때까지 늦춘다 */
const tabsGate = deferred();
const mem = new MemBackend();
const undo: (() => void)[] = [];
const uncaught: string[] = [];
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
/** 주소 받기 흉내(①): 받기 시작을 적고 시험이 풀 때까지 — 끊겨도 늦게 끝난다(브라우저보다 나쁜 꼴) */
let fetchCall: { signal: AbortSignal | undefined; done: (r: Response) => void } | null = null;
let a: Inner;
let panelMod: PanelModule;
let i18nMod: I18nModule;
let dispose: (() => void) | undefined;
let root: HTMLElement;

const notice = (): string => (a.els.notice.hidden ? '' : (a.els.notice.textContent ?? ''));
const idle = (): boolean => a.els.busy.hidden && !a.busy && a.parsingSeq === 0;
const recentNames = (): string[] => [...mem.rows.values()].map((e) => e.name).sort();
const where = (): string => location.pathname + location.search;

/** 파일을 고른 것처럼 열기 시작한다(끝났는지를 돌려준다) */
function startOpen(name: string, hold = false): () => boolean {
  nextHold = hold;
  let done = false;
  a.openFile(new File([SAMPLE as BlobPart], name)).then(
    () => void (done = true),
    (e: unknown) => void uncaught.push(`openFile 거부: ${String(e)}`),
  );
  return () => done;
}
async function openDone(name: string): Promise<void> {
  const ended = startOpen(name);
  await until(() => ended() && a.doc?.name === name && idle(), `${name} 여는 중`);
  await settle();
}
/** 모듈을 불러오는 동안만 self를 흉내 칸으로 */
async function withSelf<T>(load: () => Promise<T>): Promise<T> {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
  try {
    return await load();
  } finally {
    if (desc) Object.defineProperty(globalThis, 'self', desc);
    else Reflect.deleteProperty(globalThis, 'self');
  }
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  vi.resetModules();
  vi.doMock('../../src/app/infotab', async (importOriginal) => {
    await tabsGate.promise;
    return importOriginal();
  });
  await withSelf(() => import('../../src/worker/parse.worker'));
  expect(typeof scope.onmessage).toBe('function');
  const appMod: AppModule = await import('../../src/app/app');
  const recentMod: RecentModule = await import('../../src/app/recent');
  panelMod = await import('../../src/app/panel');
  i18nMod = await import('../../src/app/i18n');
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 맨 위 곁효과 없음). 탭 몸통(infotab)은 ③이 늦춘다
  await import('../../src/app/measure');
  await import('../../src/app/dimmarks');
  await import('../../src/app/release');
  await import('../../src/app/attrview');
  await import('../../src/app/exporter');
  await import('../../src/app/shortcuts');
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => new Promise<Response>((done) => (fetchCall = { signal: init?.signal ?? undefined, done })));
  // 그림 풀기(jsdom에 없다 — 그림 저장이 코어 그림을 부르기 전에 이름을 찾는다)
  vi.stubGlobal('createImageBitmap', async () => ({ width: 4, height: 3, close() {} }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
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
  // jsdom Blob에는 arrayBuffer가 없다(해석기가 blob.slice().arrayBuffer()로 읽는다 — FileReader로)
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
  const u = URL as unknown as Record<string, unknown>;
  const urls = [u.createObjectURL, u.revokeObjectURL];
  u.createObjectURL = () => 'blob:r341';
  u.revokeObjectURL = () => {};
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
  // 받기 실패 알림(loadFailed — ④)은 까닭을 콘솔에 남긴다 — 시험 출력에 내지 않는다
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  undo.push(() => quiet.mockRestore());
  const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
  const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
  const onWin = (e: Event): void => void uncaught.push(`창: ${String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e)}`);
  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);
  window.addEventListener('error', onWin);
  window.addEventListener('unhandledrejection', onWin);
  undo.push(() => {
    process.off('unhandledRejection', onRejection);
    process.off('uncaughtException', onException);
    window.removeEventListener('error', onWin);
    window.removeEventListener('unhandledrejection', onWin);
  });
  history.replaceState(null, '', '/opencad-skp/');
  root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new appMod.SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  a.recent = new recentMod.RecentStore(mem);
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await settle();
});
afterAll(() => {
  dispose?.();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  vi.doUnmock('../../src/app/infotab');
  vi.doUnmock('../../site/locales/de.json');
  vi.doUnmock('../../site/locales/ja.json');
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

describe('341차 (나) 실제 앱 — 차례를 뒤집어도 마지막 일이 이기고 앞 일의 결과·오류가 섞이지 않는다', () => {
  it('③ 탭 몸통 조각이 오기 전에 패널을 닫으면 조각이 와도 닫힌 채이고 초점이 튀지 않으며, 몸통은 지금 문서로 그린다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    await openDone('x341.skp');
    a.setPanelOpen(true);
    const tab = document.getElementById('ptab-outline');
    see(bad, '구성 탭 단추 없음', !!tab);
    tab?.click();
    see(bad, `받는 동안 구성 몸통이 비어야(조각을 늦춤) — ${a.panel.body.childElementCount}`, a.doc?.panelTab === 'outline' && a.panel.body.childElementCount === 0);
    document.getElementById('ptab-outline')?.focus();
    a.setPanelOpen(false);
    const was = document.activeElement;
    see(bad, '패널을 닫았는데 초점이 패널 안', !a.panel.el.contains(was));
    tabsGate.resolve();
    await panelMod.loadPanelTabs();
    await settle();
    see(bad, `조각 뒤 패널이 다시 열림(hidden ${a.panel.el.hidden}·panelOpen ${a.panelOpen})`, a.panel.el.hidden && !a.panelOpen);
    see(bad, `조각 뒤 초점이 옮겨 감(${(document.activeElement as HTMLElement | null)?.outerHTML.slice(0, 80)})`, document.activeElement === was);
    see(bad, '조각 뒤 몸통이 지금 문서의 구성으로 그려지지 않음', a.panel.doc === a.doc && a.panel.body.childElementCount > 0);
    see(bad, `알림 ${notice()}`, notice() === '');
    a.setPanelOpen(true);
    await settle();
    see(bad, '다시 연 패널이 구성 탭이 아님', !a.panel.el.hidden && document.getElementById('ptab-outline')?.getAttribute('aria-selected') === 'true' && a.panel.body.childElementCount > 0);
    see(bad, `잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`, uncaught.length === errs);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('① 여는 도중 다른 파일: 앞 파일이 늦게 끝나도(⑥ 끈 워커의 늦은 답) 화면·제목·최근 문서·주소는 뒤 파일 — 주소 받기가 늦게 끝나도 같다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const at = where();
    const doneA = startOpen('a341.skp', true);
    await until(() => !!holder(), 'a341 해석을 쥠');
    const A = holder()!;
    const doneB = startOpen('b341.skp');
    await until(() => doneB() && a.doc?.name === 'b341.skp' && idle(), 'b341 열림');
    see(bad, 'b341을 열 때 a341 워커를 끄지 않음', A.terminated);
    A.release();
    await until(() => doneA() && A.late >= 2, 'a341 늦은 답(결과·지문)');
    await until(() => recentNames().includes('b341.skp'), '최근 문서 남기기');
    await settle();
    see(bad, `① 문서 ${a.doc?.name}·제목 ${document.title} — b341`, a.doc?.name === 'b341.skp' && document.title.startsWith('b341.skp - '));
    see(bad, `① 최근 문서 ${JSON.stringify(recentNames())} — a341 없이 b341`, !recentNames().includes('a341.skp'));
    see(bad, `① 주소 ${where()} — ${at}(문서를 주소에 담지 않음)`, where() === at);
    see(bad, `① 알림 ${notice()}`, notice() === '');
    see(bad, '① 여는 중 표시가 남음', idle());
    // 주소 받기 A(늦게 끝남) → 파일 c341 → 받기가 끝남: 버리고(받기는 끊었다) c341 그대로
    const urlDone = a.openUrl('/models/u341.skp');
    await until(() => !!fetchCall, '주소 받기 시작');
    const call = fetchCall!;
    const doneC = startOpen('c341.skp');
    await until(() => doneC() && a.doc?.name === 'c341.skp' && idle(), 'c341 열림');
    see(bad, '① 다른 열기가 주소 받기를 끊지 않음', !!call.signal?.aborted);
    const posted = FakeWorker.opens;
    call.done({ ok: true, status: 200, blob: async () => new Blob([SAMPLE as BlobPart]) } as unknown as Response);
    await urlDone;
    await settle();
    see(bad, `① 늦게 받은 주소 파일이 열림 — 문서 ${a.doc?.name}·제목 ${document.title}`, a.doc?.name === 'c341.skp' && document.title.startsWith('c341.skp - '));
    see(bad, `① 늦게 받은 주소 파일을 해석함(열기 요청 ${FakeWorker.opens - posted})`, FakeWorker.opens === posted);
    see(bad, `① 알림 ${notice()}`, notice() === '');
    see(bad, '① 여는 중 표시가 남음', idle());
    fetchCall = null;
    see(bad, `잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`, uncaught.length === errs);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('② 여는 도중 「취소」: 늦게 끝난 앞 파일(⑥ 끈 워커의 늦은 답)은 열리지 않고 앞 문서·제목·최근 문서 그대로', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const before = a.doc?.name;
    const doneD = startOpen('d341.skp', true);
    await until(() => !!holder() && a.busy, 'd341 해석을 쥠');
    const D = holder()!;
    a.els.busy.querySelector<HTMLButtonElement>('.mini-btn')!.click();
    await until(() => doneD() && idle(), '「취소」');
    see(bad, '「취소」가 워커를 끄지 않음', D.terminated);
    D.release();
    await until(() => D.late >= 2, 'd341 늦은 답(결과·지문)');
    await settle();
    see(bad, `② 문서 ${a.doc?.name}·제목 ${document.title} — ${before}`, a.doc?.name === before && document.title.startsWith(`${before} - `));
    see(bad, `② 최근 문서 ${JSON.stringify(recentNames())} — d341 없음`, !recentNames().includes('d341.skp'));
    see(bad, `② 알림 ${notice()}`, notice() === '');
    see(bad, '② 여는 중 표시가 남음', idle());
    see(bad, `잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`, uncaught.length === errs);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('⑦ 끈 워커의 늦은 error·messageerror(둘이 함께)는 뒤 문서의 열기를 실패로 만들지 않고 오류 알림을 띄우지 않는다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    startOpen('e341.skp', true);
    await until(() => !!holder(), 'e341 해석을 쥠');
    const E = holder()!;
    const doneF = startOpen('f341.skp', true);
    await until(() => !!holder() && holder() !== E, 'f341 해석을 새 워커가 쥠');
    const F = holder()!;
    see(bad, 'f341을 열 때 e341 워커를 끄지 않음', E.terminated);
    // f341을 해석하는 동안 끈 e341 워커의 늦은 사건 둘
    E.fail();
    await settle();
    see(bad, `⑦ 끈 워커의 늦은 사건이 뒤 열기 위에 알림 — ${notice()}`, notice() === '');
    see(bad, '⑦ 끈 워커의 늦은 사건이 뒤 열기를 끝냄(여는 중 덮개가 걷힘)', !a.els.busy.hidden && a.busy);
    F.release();
    await until(() => doneF() && idle(), 'f341 끝');
    await settle();
    see(bad, `⑦ 문서 ${a.doc?.name}·제목 ${document.title} — f341`, a.doc?.name === 'f341.skp' && document.title.startsWith('f341.skp - '));
    see(bad, `⑦ 알림 ${notice()}`, notice() === '');
    // 다 연 뒤에 또 온 늦은 사건도 아무 일 없음
    E.fail();
    await settle();
    see(bad, `⑦ 다 연 뒤 늦은 사건 — 문서 ${a.doc?.name}·알림 ${notice()}`, a.doc?.name === 'f341.skp' && notice() === '');
    see(bad, `잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`, uncaught.length === errs);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('⑤ 그림 저장 창·저장 단추를 빠르게 두 번 — 창 하나·한 번 찍기, ⑦ 그리는 사이 상자를 닫으면(다른 파일·✕) 늦은 실패를 알리지 않는다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const dialogs = (): number => document.querySelectorAll('.export-dialog').length;
    const dialogBtn = (label: string): HTMLButtonElement | undefined => [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')].find((x) => (x.textContent ?? '').includes(label));
    const v = a.viewer!;
    let shots = 0;
    const fails: ((e: Error) => void)[] = [];
    v.toBlob = () => {
      shots++;
      return new Promise<Blob>((_ok, no) => void fails.push(no));
    };
    const failShots = (): void => {
      for (const no of fails.splice(0)) no(new Error('3D 보기 문맥이 없어 그림을 만들 수 없습니다'));
    };
    try {
      // 창 열기 단추 두 번(처음은 조각을 받는 동안 — 둘째 누름은 바쁨 깃발이 버린다): 창 하나(판단 거리 — 받은 뒤 창이 열린다)
      const open = document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]');
      see(bad, '도구 막대 「그림 저장」 단추 없음', !!open);
      open?.click();
      open?.click();
      await until(() => dialogs() > 0, '그림 저장 창');
      await settle();
      see(bad, `⑤ 창 ${dialogs()}개 — 하나`, dialogs() === 1 && !!a.exportDialog?.isOpen);
      // 「PNG 저장」 뒤 그리는 동안 「인쇄」: 한 번만 찍는다(바쁨 깃발)
      const png = dialogBtn('PNG 저장');
      see(bad, `「PNG 저장」 단추 없음(창 ${dialogs()}·${document.querySelector('.export-dialog')?.outerHTML.slice(0, 300)})`, !!png);
      png?.click();
      await until(() => shots === 1 || notice() !== '', '찍기');
      see(bad, `⑤ 첫 찍기 ${shots}·알림 ${notice()}`, shots === 1);
      dialogBtn('인쇄')?.click();
      await settle();
      see(bad, `⑤ 찍기 ${shots} — 한 번`, shots === 1);
      // 그리는 사이 다른 파일(상자가 닫힘) → 그림 실패: 새 문서 위에 「그림을 저장하지 못했습니다」를 띄우지 않는다
      await openDone('h341.skp');
      see(bad, '다른 파일을 열었는데 상자가 남음', dialogs() === 0);
      failShots();
      await settle();
      see(bad, `⑦ 닫힌 상자(다른 파일)의 늦은 실패 알림 — ${notice()}`, notice() === '');
      // ✕로 닫은 뒤 실패도 같다
      open?.click();
      await until(() => dialogs() === 1, '그림 저장 창 다시');
      const png2 = dialogBtn('PNG 저장');
      see(bad, `둘째 「PNG 저장」 단추 ${!!png2}·꺼짐 ${png2?.disabled}·바쁨 ${(a.exportDialog as unknown as { busy: boolean }).busy}·찍기 ${shots}·알림 ${notice()}`, !!png2 && !png2.disabled);
      png2?.click();
      await until(() => shots === 2, '찍기 둘째').catch(() => bad.push(`찍기 둘째 ${shots}·알림 ${notice()}`));
      document.querySelector<HTMLButtonElement>('.export-dialog .ex-head button')?.click();
      see(bad, '✕로 닫지 못함', dialogs() === 0);
      failShots();
      await settle();
      see(bad, `⑦ ✕로 닫은 상자의 늦은 실패 알림 — ${notice()}`, notice() === '');
      // 대조: 열린 상자의 실패는 그대로 알린다
      open?.click();
      await until(() => dialogs() === 1, '그림 저장 창 셋째');
      dialogBtn('PNG 저장')?.click();
      await until(() => shots === 3, '찍기 셋째');
      failShots();
      await settle();
      see(bad, `열린 상자의 실패는 알려야 — ${notice()}`, notice().includes('그림을 저장하지 못했습니다'));
    } catch (e) {
      bad.push(`멈춤: ${String(e)} — 찍기 ${shots}·창 ${dialogs()}·알림 ${notice()}`);
    } finally {
      failShots();
      document.querySelector<HTMLButtonElement>('.export-dialog .ex-head button')?.click();
      delete v.toBlob;
      a.closeNotice();
      await settle();
    }
    see(bad, `잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`, uncaught.length === errs);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('④ 언어 사전을 받는 사이 다른 언어(앞서 받지 못한 언어의 「다시 시도」): 늦게 온 앞 사전은 버리고 마지막 언어로 남는다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    dispose = await i18nMod.installLocalization(root, (...x) => a.loadFailed(...x));
    await settle();
    const pick = (code: string): HTMLButtonElement | null => document.querySelector<HTMLButtonElement>(`[data-language="${code}"]`);
    // 독일어 사전을 한 번 받지 못함(알림과 「다시 시도」)
    vi.doMock('../../site/locales/de.json', () => {
      throw new TypeError('Failed to fetch dynamically imported module: http://x/assets/de-x.js');
    });
    pick('de')?.click();
    await until(() => !a.els.notice.hidden, '독일어 받지 못함 알림');
    vi.doUnmock('../../site/locales/de.json');
    const gate = deferred();
    let served = false;
    vi.doMock('../../site/locales/ja.json', async () => {
      await gate.promise;
      served = true;
      return { default: JA };
    });
    // 메뉴로 일본어(늦게 옴) → 받는 동안 알림의 「다시 시도」로 독일어
    pick('ja')?.click();
    const retry = [...a.els.notice.querySelectorAll('button')].find((b) => b.textContent === '다시 시도');
    see(bad, '독일어 알림에 「다시 시도」 없음', !!retry);
    retry?.click();
    await until(() => document.documentElement.lang === 'de', '독일어');
    gate.resolve();
    await until(() => served, '늦은 일본어 사전');
    await settle();
    see(bad, `④ 문서 언어 ${document.documentElement.lang} — de`, document.documentElement.lang === 'de');
    see(bad, `④ 주소 ${location.pathname} — 독일어 쪽`, location.pathname.endsWith('/de/'));
    see(bad, `④ 메뉴 고름 de ${pick('de')?.getAttribute('aria-checked')}·ja ${pick('ja')?.getAttribute('aria-checked')}`, pick('de')?.getAttribute('aria-checked') === 'true' && pick('ja')?.getAttribute('aria-checked') === 'false');
    see(bad, `④ 알림 ${notice()}`, notice() === '');
    see(bad, `잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`, uncaught.length === errs);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });
});
