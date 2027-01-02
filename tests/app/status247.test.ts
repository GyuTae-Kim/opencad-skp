// @vitest-environment jsdom
/**
 * 247차: 상태 메시지(WCAG 4.1.3 Status Messages) — 초점을 옮기지 않고 화면에 나타나는 상태 글(일의 결과·진행·오류·찾은 수)은 화면 읽기에 알려져야 하고
 * (role=status·alert·log·aria-live 칸 안), 같은 글이 짧은 사이에 거듭 알려지지 않아야 한다(앱이 다시 그릴 때마다 같은 글을 새 마디로 넣음·수십 ms마다 바뀌는 진행 글).
 * 감사 표(LIVE — 줄 번호는 .runtime/r247/progress.md 표 1)와 src에서 알림 칸을 두는 자리를 소스 글로 대 보고 — 표 밖에 새 자리가 생기면(없어지면) 실패한다.
 * 고친 것: 여는 중 덮개는 덮개째 aria-live라 진행 알림(해석 워커 40 ms·큰 모형 올리기 묶음마다)마다 제목 마디를 새로 넣고 단계·% 글이 바뀌어 화면 읽기가 거듭 읽었다 —
 * 알림 칸을 제목 「… 여는 중…」 하나로 두고, 떠 있는 덮개의 같은 제목은 마디를 그대로 둔다(단계·%는 보이는 글과 진행 막대 값 — 알림 칸 밖).
 * 실제 앱 틀(SkpViewerApp.mount)에서 해석 워커 손님만 진행 알림을 보내는 가짜로 바꾸고 파일 열기(openFile)로 본다. 3D 보기 코어·측정·놓기 조각 받기는 끝나지 않는 가짜
 * (ci-guard 5 — 앱이 기다리지 않고 받는 조각이 시험 뒤에 돌지 않게, 무거운 코어를 받지 않게).
 * 251차: 표 3·5·14줄(앱이 같은 상태로 다시 그릴 때 같은 글을 새 마디로 넣음 — 남은 일)은 공통 도우미 putLive(dom.ts)로 고쳐 「고침」 — 실제 앱 틀 바뀜 셈은 putlive251.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { decomment } from '../decomment';

type AppModule = typeof import('../../src/app/app');
type CoreModule = typeof import('../../src/app/core');

// ───────────────────────── 감사 표 ─────────────────────────

type Kind = '결과' | '진행' | '오류' | '수';
type Verdict = '고침' | '지킴' | '둠';
interface Live {
  what: string;
  kinds: Kind[];
  /** 알림 칸(그 칸의 role·aria-live) */
  region: string;
  /** 같은 글이 거듭 알려지는가와 근거 */
  again: string;
  verdict: Verdict;
  /** 소스 글에서 그 칸을 두는 줄 */
  code: RegExp;
}

/** progress.md 표 1의 1~15줄(알림 칸을 두는 자리마다 한 줄) */
const LIVE: Record<number, Live> = {
  1: {
    what: '알림 상자(열기 오류·경고·받기 실패·그림 저장 실패·넓은 화면 복사 결과·2점 투시 거절·문맥 잃음)',
    kinds: ['결과', '오류'],
    region: 'role=alert(291차부터 오류·경고만 — 안내는 showNotice가 role=status로, 한 박자 뒤 글을 다시 붙임)',
    again: '바꿔 띄우면 떼고 붙임(229차 — 사용자가 거듭 누른 같은 글만 다시), 가벼운 글은 경고·오류를 덮지 않음(159차)',
    verdict: '지킴',
    code: /const notice = h\('div', \{ class: 'notice', role: 'alert', hidden: true \}\);/,
  },
  2: {
    what: '여는 중 덮개 제목 「<파일> 여는 중…」',
    kinds: ['진행'],
    region: 'aria-live polite(247차부터 제목 칸만)',
    again: '247차 고침: 떠 있는 덮개의 같은 제목은 마디 그대로 — 전에는 덮개째 알림 칸이라 진행 알림(40 ms·묶음)마다 제목 마디를 새로 넣고 단계·%가 바뀜',
    verdict: '고침',
    code: /const busyTitle = h\('div', \{ class: 'busy-title', 'data-i18n-skip': '', 'aria-live': 'polite' \}\);/,
  },
  3: {
    what: '측정 띠 결과·안내 글(좁은 화면·손가락 기기)',
    kinds: ['결과'],
    region: 'aria-live polite',
    again: '251차 고침: putLive — 같은 상태로 다시 그리면(refreshStatus 18곳 — 안내 수·패널·펼침·장면) 같은 마디 그대로, 숨으면 비움(전에는 같은 글도 새 마디)',
    verdict: '고침',
    code: /const measureText = h\('div', \{ class: 'mb-text', 'aria-live': 'polite' \}\);/,
  },
  4: {
    what: '측정 띠 잠깐 알림(복사했습니다·못했습니다·안내 두기 켬/끔)',
    kinds: ['결과'],
    region: 'role=status',
    again: 'sayLive again — 사용자가 거듭한 같은 글만 다시(222차)',
    verdict: '지킴',
    code: /const measureFlash = h\('div', \{ class: 'measure-flash', role: 'status', hidden: true \}\);/,
  },
  5: {
    what: '고른 것 카드 글(좁은 화면·패널 닫힘)',
    kinds: ['결과'],
    region: 'aria-live polite',
    again: '251차 고침: putLive — 같은 고른 것으로 다시 그리면(refreshSelBar — 장면 바꿈·안내 수 등) 같은 마디 그대로, 숨으면 비움(전에는 같은 글도 새 마디)',
    verdict: '고침',
    code: /const selText = h\('div', \{ class: 'mb-text', 'aria-live': 'polite' \}\);/,
  },
  6: {
    what: '새 판 띠(새 버전이 있습니다)',
    kinds: ['결과'],
    region: 'role=status',
    again: '숨김만 풂 — 글 마디 그대로',
    verdict: '지킴',
    code: /\{ class: 'update-bar', role: 'status', hidden: true \},/,
  },
  7: {
    what: '전체 값 읽기 실패(속성 사전)',
    kinds: ['오류'],
    region: 'role=alert',
    again: '버튼 자리에 한 번 붙음(152차 — 성공은 초점이 값 칸으로)',
    verdict: '지킴',
    code: /h\('p', \{ class: 'hint', role: 'alert' \}, '전체 값을 읽지 못했습니다\.'\)/,
  },
  8: {
    what: '그림 저장 창 진행 「그림 만드는 중…」',
    kinds: ['진행'],
    region: 'aria-live polite',
    again: '누름마다 한 번 — 끝은 창 닫힘·내려받기/공유(브라우저), 실패는 알림 상자',
    verdict: '지킴',
    code: /const status = h\('p', \{ class: 'ex-status', 'aria-live': 'polite' \}\);/,
  },
  9: {
    what: '구성 찾기 찾은 수(나무 없는 목록)',
    kinds: ['수'],
    region: 'aria-live polite',
    again: '입력마다(사용자) — 패널 다시 그림은 글을 넣은 뒤 붙는 새 칸',
    verdict: '지킴',
    code: /const found = h\('p', \{ class: 'hint search-note', hidden: true, 'aria-live': 'polite' \}\);/,
  },
  10: {
    what: '구성 찾기 찾은 수(나무)',
    kinds: ['수'],
    region: 'aria-live polite',
    again: '9와 같음',
    verdict: '지킴',
    code: /const found = h\('p', \{ class: 'hint search-note', hidden: true, 'aria-live': 'polite' \}\);/,
  },
  11: {
    what: '가상 커서 알림 칸(찍은 점·결과 줄·고른 것·잠금·끝 닿음)',
    kinds: ['결과'],
    region: 'role=status(숨은 칸)',
    again: 'sayLive — 사용자 거듭만 다시(222~224차), 키 밖 변화는 가라앉은 뒤 한 번(127차)',
    verdict: '지킴',
    code: /el\.setAttribute\('role', 'status'\);/,
  },
  12: {
    what: '측정 툴팁(스냅 이름·Tab 차례, 진행 중 길이·각도 — 마우스·펜)',
    kinds: ['결과'],
    region: 'role=status(가상 커서는 aria-hidden — 125차)',
    again: '291차 고침: 글이 바뀌면 알림을 끈 채(aria-live off) 보이기만, 0.5초 그대로면 켜고 다시 붙여 한 번 — 전에는 진행 중 값이 커서마다 바뀌고 같은 글도 그리기 틀마다 새 마디(마우스 60번·궤도 끌기 60번에 알림 60번, liveregion291)',
    verdict: '고침',
    code: /this\.tip\.setAttribute\('role', 'status'\);/,
  },
  13: {
    what: '탭 몸통 받기 실패 글',
    kinds: ['오류'],
    region: 'role=alert',
    again: '다시 그림의 같은 글은 role 없이(234차)',
    verdict: '지킴',
    code: /role: failShown\.get\(body\) === key \? undefined : 'alert'/,
  },
  14: {
    what: '패널 아래 띠(고른 것·점 자리·측정 결과·안내·최근 측정 — 버튼 포함)',
    kinds: ['결과'],
    region: 'aria-live polite',
    again: '251차 고침(글 줄): putLive — 같은 글 줄은 마디 그대로, 버튼 줄·최근 측정(처리기)은 늘 새로(전에는 refreshSelection·refreshVisibility마다 통째로). 322차: 장면 재생 동안은 알림을 끔(장면마다 다시 넣은 버튼 줄을 읽었다)',
    verdict: '고침',
    code: /this\.foot = h\('div', \{ class: 'pfoot', hidden: true, 'aria-live': 'polite' \}\);/,
  },
  15: {
    what: '측정값 칸 말풍선(치세요·못 읽음·못 넣은 까닭)',
    kinds: ['오류'],
    region: 'role=status + aria-live polite(한 칸에 둘 — 같은 마디의 같은 값이라 알림 칸 하나)',
    again: 'sayLive again — 사용자 거듭만 다시(222차), 칸의 aria-describedby는 설명(알림 아님)',
    verdict: '지킴',
    code: /this\.msg = h\('span', \{ id: `\$\{id\}-msg`, class: 'vcb-msg', role: 'status', 'aria-live': 'polite', hidden: true \}\);/,
  },
  // 유입 ④-1: 처음 화면 「주소로 열기」 창 — 받지 않는 주소의 까닭 글(창마다 새 칸, 넣기마다 글을 다시 채워 같은 까닭도 다시 알림 — 사용자가 거듭 넣은 것뿐)
  16: {
    what: '「주소로 열기」 창의 받지 않는 주소 까닭 글',
    kinds: ['오류'],
    region: 'role=alert(숨은 칸이 글과 함께 뜰 때 읽힘)',
    again: '넣기(Enter·「열기」)마다 다시 채움 — 사용자 거듭만, 고쳐 치면 숨김',
    verdict: '지킴',
    code: /const error = h\('p', \{ class: 'ou-error', id: 'ou-error', role: 'alert', 'data-i18n-skip': '', hidden: true \}\);/,
  },
  // 559차: 3D 파일 저장 창 — 만드는 중·취소·넣지 않은 것·고른 것이 없음
  17: {
    what: '3D 파일 저장 창의 상태(만드는 중·저장한 파일과 넣지 않은 것·담을 것이 없음)',
    kinds: ['진행', '결과'],
    region: 'aria-live polite',
    again: '누름마다 글을 다시 채움(사용자 거듭만) — 진행 비율은 막대에만, 실패는 알림 상자',
    verdict: '지킴',
    code: /const status = h\('div', \{ class: 'ex-status', 'aria-live': 'polite' \}\);/,
  },
  // 561차: 앞 판과 견주기 탭, 그림 저장 창의 「인쇄 크기」
  18: {
    what: '견주기 탭의 상태(읽는 단계·찾은 차이의 수·견줄 수 없는 까닭)',
    kinds: ['진행', '결과', '오류'],
    region: 'role=status, 견주지 못했으면 role=alert(탭을 다시 그릴 때마다 새 칸)',
    again: '단계 글이 바뀔 때만 갈아 넣음 — 비율은 막대에만. 다른 탭에서 끝나면 알림 상자',
    verdict: '지킴',
    code: /const status = h\('p', \{ class: 'cmp-status', role: failed \? 'alert' : 'status' \}\);/,
  },
  19: {
    what: '견주기 탭의 지금 차이 차례(「3 / 4」)',
    kinds: ['수'],
    region: 'role=status',
    again: '차이를 오갈 때마다 다른 수(사용자가 누른 것만)',
    verdict: '지킴',
    code: /h\('span', \{ class: 'cmp-at', role: 'status' \}\)/,
  },
  20: {
    what: '그림 저장 창의 축척 알림(고를 수 없는 까닭·읽지 못한 축척·종이를 넘음)',
    kinds: ['결과', '오류'],
    region: 'aria-live polite',
    again: '같은 글이면 다시 넣지 않음(카메라가 움직이는 동안 되풀이 0)',
    verdict: '지킴',
    code: /note = h\('p', \{ class: 'ex-note', 'aria-live': 'polite' \}\);/,
  },
  // 563차: 판 부품 탭
  21: {
    what: '판 부품 탭의 상태(찾는 중·찾은 종류와 개수·찾지 못한 까닭)',
    kinds: ['진행', '결과', '오류'],
    region: 'role=status, 찾지 못했으면 role=alert(탭을 다시 그릴 때마다 새 칸)',
    again: '찾기 시작할 때와 끝날 때만 — 비율은 막대에만. 다른 탭에서 끝나면 알림 상자',
    verdict: '지킴',
    code: /const status = h\('p', \{ class: 'cmp-status', role: failed \? 'alert' : 'status' \}\);/,
  },
  22: {
    what: '판 부품 탭의 저장한 파일(이름·실제 크기)',
    kinds: ['결과'],
    region: 'role=status',
    again: '저장할 때마다(사용자가 누른 것만)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'plate-said', role: 'status', 'data-i18n-skip': '' \}\)/,
  },
  // 565차: 재단 배치
  23: {
    what: '재단 배치의 쓸 수 없는 값 까닭',
    kinds: ['오류'],
    region: 'role=alert(숨겨 두었다가 까닭이 있을 때 보임)',
    again: '배치하기를 누를 때마다 다시 채움(사용자가 누른 것만), 고쳐 치면 숨김',
    verdict: '지킴',
    code: /const error = h\('p', \{ class: 'nest-error', id: this\.host\.way \? 'pool-nest-error' : 'nest-error', role: 'alert', hidden: true \}\);/,
  },
  24: {
    what: '재단 배치의 상태(앉히는 중·원판 장수와 쓴 넓이·앉힐 것이 없음)',
    kinds: ['진행', '결과'],
    region: 'role=status(탭을 다시 그릴 때마다 새 칸)',
    again: '셈이 길 때 한 번과 끝날 때만',
    verdict: '지킴',
    code: /const status = h\('p', \{ class: 'cmp-status', role: 'status' \}\);/,
  },
  25: {
    what: '재단 배치의 저장한 파일(이름·크기)',
    kinds: ['결과'],
    region: 'role=status',
    again: '저장할 때마다(사용자가 누른 것만)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'nest-said', role: 'status', \.\.\.skip \}\)/,
  },
  // 571차: 붙는 자리의 저장한 파일, 이름표 인쇄
  26: {
    what: '붙는 자리의 저장한 파일(이름)',
    kinds: ['결과'],
    region: 'role=status',
    again: '저장할 때마다(사용자가 누른 것만)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'join-said', role: 'status', 'data-i18n-skip': '' \}\)/,
  },
  27: {
    what: '이름표 용지의 쓸 수 없는 값 까닭',
    kinds: ['오류'],
    region: 'role=alert(숨겨 두었다가 까닭이 있을 때 보임)',
    again: '인쇄를 누를 때마다 다시 채움(사용자가 누른 것만), 고쳐 치면 숨김',
    verdict: '지킴',
    code: /const error = h\('p', \{ class: 'nest-error', id: site \? 'pool-label-error' : 'label-error', role: 'alert', hidden: true \}\);/,
  },
  28: {
    what: '이름표와 종이의 장수',
    kinds: ['결과'],
    region: 'role=status',
    again: '칸을 고쳐 장수가 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /const sum = h\('p', \{ class: 'cmp-status label-sum', role: 'status' \}\);/,
  },
  // 572차: 앞 판과 견준 부품
  29: {
    what: '앞 판의 부품과 견주는 중',
    kinds: ['진행'],
    region: 'role=status(탭을 다시 그릴 때마다 새 칸)',
    again: '견주기 시작할 때만 — 비율은 막대에만',
    verdict: '지킴',
    code: /busy \? h\('p', \{ class: 'cmp-status', role: 'status' \}, '앞 판의 부품과 견주는 중…'\)/,
  },
  30: {
    what: '앞 판과 견준 부품의 갈래마다의 수',
    kinds: ['결과'],
    region: 'role=status(줄마다 하나씩인 목록을 품음)',
    again: '끝났을 때만',
    verdict: '지킴',
    code: /h\('div', \{ role: 'status', 'data-i18n-skip': '' \}, h\('ul', \{ class: 'ver-sum' \}/,
  },
  31: {
    what: '다른 부품이 없음·견주지 못한 까닭',
    kinds: ['결과', '오류'],
    region: 'role=status, 견주지 못했으면 role=alert',
    again: '끝났을 때만. 다른 탭에서 끝나면 알림 상자',
    verdict: '지킴',
    code: /h\('p', \{ class: 'cmp-status', role: failed \? 'alert' : 'status', 'data-i18n-skip': '' \}/,
  },
  32: {
    what: '앞 판과 견준 부품의 저장한 파일(이름)',
    kinds: ['결과'],
    region: 'role=status',
    again: '저장할 때마다(사용자가 누른 것만)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'ver-said', role: 'status', 'data-i18n-skip': '' \}\)/,
  },
  // 575차: 엣지 테이프의 두께
  33: {
    what: '재단 크기를 셈한 부품과 셈하지 못한 부품의 수',
    kinds: ['결과'],
    region: 'role=status(두께를 넣지 않았으면 숨김)',
    again: '두께를 고쳐 수가 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('p', \{ class: 'cmp-status edge-cuts', role: 'status', 'data-i18n-skip': '' \}\)/,
  },
  34: {
    what: '테이프의 두께를 읽지 못한 까닭',
    kinds: ['오류'],
    region: 'role=alert(숨겨 두었다가 까닭이 있을 때 보임)',
    again: '읽지 못하는 글이 된 때만, 고쳐 치면 숨김',
    verdict: '지킴',
    code: /const error = h\('p', \{ class: 'nest-error', id: `edge-error-\$\{i\}`, role: 'alert', hidden: true \}/,
  },
  // 579차: 각재 자르기
  35: {
    what: '각재 자르기의 쓸 수 없는 값 까닭',
    kinds: ['오류'],
    region: 'role=alert(숨겨 두었다가 까닭이 있을 때 보임)',
    again: '원재 셈하기를 누를 때마다 다시 채움(사용자가 누른 것만), 고쳐 치면 숨김',
    verdict: '지킴',
    code: /const error = h\('p', \{ class: 'nest-error', id: this\.host\.site \? 'pool-bar-error' : 'bar-error', role: 'alert', hidden: true \}\);/,
  },
  36: {
    what: '드는 원재와 자를 각재의 수·자를 것이 없음',
    kinds: ['결과'],
    region: 'role=status(탭을 다시 그릴 때마다 새 칸)',
    again: '셈한 뒤 한 번',
    verdict: '지킴',
    code: /const status = h\('p', \{ class: 'cmp-status bar-sum', role: 'status' \}\);/,
  },
  37: {
    what: '각재 자르기의 저장한 파일(이름·크기)',
    kinds: ['결과'],
    region: 'role=status',
    again: '저장할 때마다(사용자가 누른 것만)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'nest-said', role: 'status', \.\.\.skip \}, \.\.\.this\.told\(\)\)/,
  },
  // 586차: 가공 합계
  38: {
    what: '가공 합계의 부품 수',
    kinds: ['결과'],
    region: 'role=status',
    again: '묶음을 펴거나 테이프의 두께가 바뀔 때(다시 그림)',
    verdict: '지킴',
    code: /h\('p', \{ class: 'cmp-status', role: 'status' \}, added\(sums\)\),/,
  },
  39: {
    what: '가공 합계의 저장한 파일(이름)',
    kinds: ['결과'],
    region: 'role=status',
    again: '저장할 때마다(사용자가 누른 것만)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'nest-said', role: 'status', \.\.\.SKIP \}\)/,
  },
  // 588차: 가공 도면 인쇄
  40: {
    what: '가공 도면의 쓸 수 없는 부품 번호의 까닭',
    kinds: ['오류'],
    region: 'role=alert(숨겨 두었다가 까닭이 있을 때 보임)',
    again: '인쇄를 누를 때마다(사용자가 누른 것만), 고쳐 치면 숨김',
    verdict: '지킴',
    code: /const error = h\('p', \{ class: 'nest-error', id: site \? 'pool-draw-error' : 'draw-error', role: 'alert', hidden: true \}, /,
  },
  41: {
    what: '도면을 만들 부품의 수',
    kinds: ['결과'],
    region: 'role=status',
    again: '칸을 고쳐 수가 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /const sum = h\('p', \{ class: 'cmp-status draw-sum', role: 'status' \}\);/,
  },
  // 589차: 조립 그림
  42: {
    what: '떨어뜨릴 방향을 정하지 못했거나 인쇄할 그림을 만들지 못한 까닭',
    kinds: ['오류'],
    region: 'role=alert(숨겨 두었다가 까닭이 있을 때 보임)',
    again: '막대를 움직이거나 인쇄를 누를 때마다(사용자가 누른 것만). 카메라를 돌릴 때마다 바뀌는 번호의 수는 알림 칸이 아니다',
    verdict: '지킴',
    code: /h\('p', \{ class: 'nest-error', role: 'alert', hidden: true \}\),/,
  },
  // 590차: 치수 도면
  43: {
    what: '도면을 그리지 못했거나 그릴 것이 없는 까닭',
    kinds: ['오류'],
    region: 'role=alert(숨겨 두었다가 까닭이 있을 때 보임)',
    again: '다시 그릴 때마다(사용자가 앞으로 볼 쪽을 바꾸거나 숨긴 것이 달라졌을 때만)',
    verdict: '지킴',
    code: /h\('p', \{ class: 'nest-error', role: 'alert', hidden: true \}\),/,
  },
  44: {
    what: '도면을 그리는 중, 전체 크기와 축척, 적지 못한 치수의 수, 저장한 파일',
    kinds: ['결과', '진행'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'size-said', role: 'status', 'data-i18n-skip': '' \}\),/,
  },
  // 591차: 작업 묶음
  45: {
    what: '작업 묶음을 만들지 못했거나 인쇄하지 않은 까닭, 하나도 고르지 않음',
    kinds: ['오류'],
    region: 'role=alert(숨겨 두었다가 까닭이 있을 때 보임)',
    again: '글이 달라질 때만',
    verdict: '지킴',
    code: /h\('p', \{ class: 'nest-error', id: 'pack-error', role: 'alert', hidden: true \}\),/,
  },
  46: {
    what: '적어도 몇 쪽인지, 쪽을 만드는 중, 모두 몇 쪽이고 무엇을 뺐는지',
    kinds: ['결과', '진행'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'pack-said', role: 'status', 'data-i18n-skip': '' \}\),/,
  },
  // 592차: 가구 나누기
  47: {
    what: '가구 몇 개로 나눴는지와 들지 않은 부품의 수, 나누는 중',
    kinds: ['결과', '진행'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'furn-said', role: 'status', \.\.\.SKIP \}\),/,
  },
  48: {
    what: '가구 번호로 쓸 수 없는 값의 까닭, 나누지 못함',
    kinds: ['오류'],
    region: 'role=alert(숨겨 두었다가 까닭이 있을 때 보임)',
    again: '글이 달라질 때만',
    verdict: '지킴',
    code: /h\('p', \{ class: 'nest-error', id: 'furn-error', role: 'alert', hidden: true \}\),/,
  },
  // 593차: 이 파일에서 고친 것
  49: {
    what: '이 브라우저에 기억한 것의 갈래, 앞에 저장한 파일에서 맞는 것만 되살렸다는 것, 지웠다는 것',
    kinds: ['결과'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 그리지 않음)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'keep-said', role: 'status', \.\.\.skip \}, /,
  },
  // 595차: 이미 자른 개수
  50: {
    what: '이미 자른 개수로 쓸 수 없는 값의 까닭',
    kinds: ['오류'],
    region: 'role=alert(숨겨 두었다가 까닭이 있을 때 보임)',
    again: '숨겼다 보일 때만',
    verdict: '지킴',
    code: /h\('p', \{ class: 'nest-error', id: 'recut-error', role: 'alert', hidden: true \}, /,
  },
  // 596차: 철물 목록
  51: {
    what: '철물을 세는 중과 세지 못한 까닭',
    kinds: ['진행', '오류'],
    region: 'role=status, 세지 못했으면 role=alert',
    again: '목록을 처음 셀 때 한 번(까닭은 그 자리에 새로 놓일 때)',
    verdict: '지킴',
    code: /h\('p', \{ class: this\.failed \? 'nest-error' : 'cmp-status', role: this\.failed \? 'alert' : 'status' \}, /,
  },
  52: {
    what: '철물이 몇 종 몇 개이고 몇 종을 뺐는지',
    kinds: ['결과', '수'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('p', \{ class: 'cmp-status goods-sum', role: 'status', \.\.\.SKIP \}, /,
  },
  53: {
    what: '저장한 철물 CSV의 이름',
    kinds: ['결과'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('p', \{ class: 'hint goods-said', role: 'status', \.\.\.SKIP \}\)/,
  },
  // 598차: 재료비 셈
  54: {
    what: '재료비의 합(값이 있는 것만 더했으면 그렇다고)',
    kinds: ['결과', '수'],
    region: 'role=status',
    again: '글이 달라질 때만. 치는 동안에는 aria-busy라 다 친 다음에 한 번',
    verdict: '지킴',
    code: /h\('p', \{ class: 'cmp-status cost-sum', role: 'status', \.\.\.SKIP \}\)/,
  },
  55: {
    what: '읽지 못한 값',
    kinds: ['오류'],
    region: 'role=alert',
    again: '잘못 친 칸이 처음 생길 때(까닭은 그 자리에 새로 놓일 때)',
    verdict: '지킴',
    code: /h\('p', \{ class: 'nest-error', id: 'cost-error', role: 'alert', hidden: true \}\)/,
  },
  56: {
    what: '저장한 재료비 CSV와 값 파일의 이름, 가져온 값의 수와 되돌림, 기억하지 못함',
    kinds: ['결과'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'nest-said cost-said', role: 'status', \.\.\.SKIP \}\)/,
  },
  // 599차: 재단 의뢰표
  57: {
    what: '표의 시트 · 줄 · 부품의 수',
    kinds: ['결과', '수'],
    region: 'role=status',
    again: '글이 달라질 때만(서식을 고쳐도 수가 같으면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('p', \{ class: 'cmp-status order-sum', role: 'status', \.\.\.SKIP \}\)/,
  },
  58: {
    what: '저장한 파일의 이름, 복사함, 더하고 지우고 되돌리고 가져온 서식, 기억하지 못함',
    kinds: ['결과'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'nest-said order-said', role: 'status', \.\.\.SKIP \}\)/,
  },
  // 600차
  59: {
    what: '업체 견본에서 정한 칸의 수와 남은 칸, 머리 줄을 찾지 못함',
    kinds: ['결과', '수'],
    region: 'role=status',
    again: '고를 때마다 묶음을 새로 그린다(남은 수가 달라진 글)',
    verdict: '지킴',
    code: /h\('p', \{ class: `cmp-status order-asked/,
  },
  60: {
    what: '도면을 그리지 못한 까닭, 넣을 장면이 없음, 만드는 동안 바뀐 것이 있음',
    kinds: ['오류'],
    region: 'role=alert',
    again: '글이 달라질 때만',
    verdict: '지킴',
    code: /h\('p', \{ class: 'nest-error', role: 'alert', hidden: true \}\)/,
  },
  61: {
    what: '그림과 쪽의 수, 그리는 중, 인쇄한 쪽의 수, 저장한 DXF의 이름, 기억하지 못함',
    kinds: ['결과', '진행', '수'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'sheet-said', role: 'status', \.\.\.SKIP \}\)/,
  },
  // 601차
  62: {
    what: '작업장 화면의 없는 번호 까닭',
    kinds: ['오류'],
    region: 'role=alert',
    again: '번호를 고쳐 치면 숨기고, 다시 찾을 때 다시 보임',
    verdict: '지킴',
    code: /const error = h\('p', \{ class: 'nest-error', id: 'shop-error', role: 'alert', hidden: true \}/,
  },
  63: {
    what: '작업장 화면에서 방금 표시하거나 푼 것, 되돌린 것',
    kinds: ['결과', '수'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('p', \{ class: 'shop-said', role: 'status', \.\.\.SKIP \}\)/,
  },
  64: {
    what: '작업장 화면에서 원판에 앉히는 중(602차: 원재를 셈하는 중도)',
    kinds: ['진행'],
    region: 'role=status',
    again: '앉히는 동안 한 번',
    verdict: '지킴',
    code: /h\('p', \{ class: 'shop-note', role: 'status' \}, words\.wait\)/,
  },
  65: {
    what: '저장한 표시 파일의 이름, 읽은 표시의 수와 읽지 못한 까닭',
    kinds: ['결과', '수'],
    region: 'role=status',
    again: '탭을 다시 그릴 때(저장하거나 읽은 때)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'shop-told', role: 'status', \.\.\.SKIP \}/,
  },
  // 604차
  68: {
    what: '점검에서 지금 보는 것(3D 위의 띠)',
    kinds: ['결과'],
    region: 'role=status',
    again: '앞이나 다음 자리로 옮길 때',
    verdict: '지킴',
    code: /h\('p', \{ class: 'check-now', role: 'status', \.\.\.SKIP \}\)/,
  },
  69: {
    what: '점검의 칸을 읽지 못한 까닭, 점검하지 못한 까닭, 그림을 만들지 못한 까닭',
    kinds: ['오류'],
    region: 'role=alert',
    again: '숨겼다가 까닭이 생기거나 달라질 때',
    verdict: '지킴',
    code: /h\('p', \{ class: 'nest-error', role: 'alert', hidden: true \}\),$/,
  },
  70: {
    what: '점검하는 중, 살필 것의 수',
    kinds: ['결과', '진행', '수'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('p', \{ class: 'cmp-status check-said', role: 'status', \.\.\.SKIP \}\)/,
  },
  // 605차
  71: {
    what: '견적을 셈하는 중, 셈하지 못한 까닭',
    kinds: ['진행', '오류'],
    region: 'role=status(셈하는 중) · role=alert(못한 까닭)',
    again: '셈을 시작할 때와 못했을 때 새로 넣음',
    verdict: '지킴',
    code: /role: this\.failed \? 'alert' : 'status' \}, this\.failed \|\| '견적을 셈하는 중…'\)/,
  },
  72: {
    what: '견적의 합계와 가구의 수',
    kinds: ['결과', '수'],
    region: 'role=status',
    again: '글이 달라질 때만. 치는 동안에는 aria-busy로 미룸',
    verdict: '지킴',
    code: /h\('p', \{ class: 'cmp-status quote-sum-now', role: 'status', \.\.\.SKIP \}\)/,
  },
  73: {
    what: '견적서를 인쇄할 수 없는 까닭(읽지 못한 값, 값이 없는 가구, 세율 없음)',
    kinds: ['오류'],
    region: 'role=alert',
    again: '숨겼다가 까닭이 생기거나 달라질 때',
    verdict: '지킴',
    code: /h\('p', \{ class: 'nest-error', id: 'quote-error', role: 'alert', hidden: true \}\)/,
  },
  74: {
    what: '견적서를 만드는 중, 만든 쪽의 수, 받은 파일의 이름, 만들지 못한 까닭',
    kinds: ['결과', '진행'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'quote-said', role: 'status', \.\.\.SKIP \}\)/,
  },
  75: {
    what: '앞 견적과 달라진 것',
    kinds: ['결과'],
    region: 'role=status',
    again: '달라진 것이 바뀔 때만',
    verdict: '지킴',
    code: /h\('ul', \{ class: 'nest-left quote-diff', role: 'status', \.\.\.SKIP \}\)/,
  },
  // 606차
  76: {
    what: '묶음을 나누는 중, 묶음의 수와 무게, 부피의 합',
    kinds: ['진행', '결과', '수'],
    region: 'role=status(다시 그려도 그 자리에 있음)',
    again: '글이 달라질 때만',
    verdict: '지킴',
    code: /h\('p', \{ class: 'cmp-status load-sum', role: 'status', \.\.\.SKIP \}\)/,
  },
  77: {
    what: '인쇄한 묶음 이름표와 출고 목록의 수, 기억하지 못했다는 말',
    kinds: ['결과'],
    region: 'role=status(다시 그려도 그 자리에 있음)',
    again: '글이 달라질 때만. 칸을 고치면 지움',
    verdict: '지킴',
    code: /h\('p', \{ class: 'hint load-said', role: 'status', \.\.\.SKIP \}\)/,
  },
  78: {
    what: '묶음을 나누지 못한 까닭',
    kinds: ['오류'],
    region: 'role=alert',
    again: '나누지 못했을 때 새로 넣음',
    verdict: '지킴',
    code: /\[h\('p', \{ class: 'nest-error', role: 'alert' \}, '묶음을 나누지 못했습니다\.'\)\] : \[\]/,
  },
  79: {
    what: '포장과 출고의 한계와 밀도를 읽지 못한 까닭',
    kinds: ['오류'],
    region: 'role=alert',
    again: '읽지 못한 값을 넣어 다시 그릴 때, 고치면 숨김',
    verdict: '지킴',
    code: /h\('p', \{ class: 'nest-error', id: 'load-error', role: 'alert', hidden: !wrong \}/,
  },
  80: {
    what: '작업장 화면에서 묶음을 나누지 못한 까닭',
    kinds: ['오류'],
    region: 'role=alert',
    again: '나누지 못했을 때 새로 넣음',
    verdict: '지킴',
    code: /h\('p', \{ class: 'shop-note', role: 'alert' \}, '묶음을 나누지 못했습니다\.'\)/,
  },
  81: {
    what: '작업장 화면에서 묶음을 나누는 중',
    kinds: ['진행'],
    region: 'role=status',
    again: '나누는 동안 한 번',
    verdict: '지킴',
    code: /h\('p', \{ class: 'shop-note', role: 'status' \}, '묶음을 나누는 중…'\)/,
  },
  // 608차 설치도와 작업장 화면의 설치할 것
  82: { what: '설치도를 만들지 못한 까닭', kinds: ['오류'], region: 'role=alert', again: '만들지 못했을 때 새로 넣음', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', role: 'alert' \}, this\.failed\) : h\('p', \{ class: 'cmp-status', role: 'status' \}, '놓을 자리를 재는 중…'\)/ },
  83: { what: '놓을 것과 벽면, 설치할 것의 수', kinds: ['수'], region: 'role=status', again: '다시 그릴 때', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status put-sum', role: 'status', \.\.\.SKIP \}/ },
  84: { what: '방금 옮기거나 인쇄한 것', kinds: ['결과'], region: 'role=status', again: '다시 그릴 때, 없으면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'hint put-said', role: 'status', hidden: !this\.said\.length, / },
  85: { what: '설치도의 문의 크기를 읽지 못한 까닭', kinds: ['오류'], region: 'role=alert', again: '읽지 못한 값을 넣어 다시 그릴 때, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'put-error', role: 'alert', hidden: !bad \}/ },
  86: { what: '설치도의 그림을 만들지 못한 까닭', kinds: ['오류'], region: 'role=alert', again: '만들지 못했을 때 새로 넣음', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', role: 'alert' \}, uiText\('그림을 만들지 못했습니다'\)\)/ },
  87: { what: '작업장 화면에서 설치도를 만들지 못한 까닭', kinds: ['오류'], region: 'role=alert', again: '만들지 못했을 때 새로 넣음', verdict: '지킴', code: /h\('p', \{ class: 'shop-note', role: 'alert' \}, '설치도를 만들지 못했습니다\.'\)/ },
  88: { what: '작업장 화면에서 놓을 자리를 재는 중', kinds: ['진행'], region: 'role=status', again: '재는 동안 한 번', verdict: '지킴', code: /h\('p', \{ class: 'shop-note', role: 'status' \}, '놓을 자리를 재는 중…'\)/ },
  // 609차 여러 현장 함께 재단
  89: { what: '파일을 모으지 못한 까닭, 쓸 수 없는 벌 수', kinds: ['오류'], region: 'role=alert', again: '못 했을 때 다시 그리며, 없으면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', role: 'alert', hidden: !this\.bad\.length, \.\.\.SKIP \}/ },
  90: { what: '읽는 중인 파일과 방금 한 것', kinds: ['진행', '결과'], region: 'role=status', again: '다시 그릴 때', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status pool-said', role: 'status', \.\.\.SKIP \}/ },
  91: { what: '원판 값을 읽지 못한 까닭', kinds: ['오류'], region: 'role=alert', again: '읽지 못한 값을 넣었을 때, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'pool-price-error', role: 'alert', hidden: true \}/ },
  // 610차 가진 재료와 발주
  92: { what: '발주 목록에서 읽지 못한 칸과 하지 못한 일의 까닭', kinds: ['오류'], region: 'role=alert', again: '못 했을 때 다시 그리며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', role: 'alert', id: `\$\{id\}-error`, \.\.\.SKIP, hidden: / },
  93: { what: '발주 목록에서 방금 적은 것', kinds: ['결과'], region: 'role=status', again: '다시 그릴 때', verdict: '지킴', code: /^\s*h\('p', \{ class: 'cmp-status stock-said', role: 'status', \.\.\.SKIP \}/ },
  94: { what: '접어 둔 채로 다 자른 원판을 장부에 적은 것', kinds: ['결과'], region: 'role=status', again: '〃', verdict: '지킴', code: /this\.body\.append\(h\('p', \{ class: 'cmp-status stock-said', role: 'status', \.\.\.SKIP \}/ },
  // 611차 나란한 문짝의 무늬 잇기
  95: { what: '문짝과 서랍을 찾는 중 · 찾지 못함 · 방금 고친 것', kinds: ['진행', '결과'], region: 'role=status', again: '다시 그릴 때', verdict: '지킴', code: /^\s*h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.busy \? / },
  96: { what: '묶음에 더하지 못한 까닭, 읽지 못한 문짝 사이', kinds: ['오류'], region: 'role=alert', again: '못 했을 때 다시 그리며, 고치면 숨김', verdict: '지킴', code: /const error = h\('p', \{ class: 'nest-error', id: `match-error-\$\{k\}`, role: 'alert', hidden: !bad, / },
  // 612차 원판을 켜는 차례
  97: { what: '모든 원판의 걸음과 조기대를 옮기는 수', kinds: ['결과', '수'], region: 'role=status', again: '펼 때와 톱의 한계를 고칠 때 한 번(나눠 셈한 끝에만)', verdict: '지킴', code: /const sum = h\('p', \{ class: 'hint saw-sum', role: 'status', 'data-i18n-skip': '' \}\);/ },
  98: { what: '톱의 한계나 겹칠 장수로 받지 못한 까닭', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 다시 그리며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id, role: 'alert', hidden: !whys\.length \}/ },
  99: { what: '작업장 화면에서 원판을 다 켰다', kinds: ['결과'], region: 'role=status', again: '마지막 걸음을 켰을 때', verdict: '지킴', code: /h\('p', \{ class: 'shop-note', role: 'status' \}, '이 원판을 다 켰습니다\.'\)/ },
  100: { what: '켜는 차례의 몇 번 걸음인가', kinds: ['결과'], region: 'role=status', again: '걸음을 넘길 때마다(사용자가 누른 것만)', verdict: '지킴', code: /h\('p', \{ class: 'shop-saw-no', role: 'status', \.\.\.SKIP \}, sawTitle\(at, all\)\)/ },
  // 613차 철물 구멍의 틀
  101: { what: '기억한 틀의 수, 견주는 중, 더하고 지우고 가져온 것', kinds: ['결과', '진행', '수'], region: 'role=status', again: '틀을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.said\.length \? this\.said : / },
  102: { what: '틀의 칸에 받지 못한 글이 있거나 견주지 못한 까닭', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 다시 그리며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'sets-error', role: 'alert', hidden: !error \}, error\)/ },
  // 614차 크기를 바꾼 가구
  103: { what: '크기의 칸에 받지 못한 글이 있거나 지을 수 없는 까닭', kinds: ['오류'], region: 'role=alert', again: '못 받았거나 지을 수 없을 때 다시 그리며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error resize-stops', id: 'resize-error', role: 'alert', hidden: !errors\.length, / },
  104: { what: '지금 크기, 짓는 중, 지은 크기, 모음에 더한 수', kinds: ['결과', '진행', '수'], region: 'role=status', again: '지을 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(status\)\)/ },
  // 615차 마감 바꿔 보기와 제안서
  105: { what: '부품의 재질을 읽는 중이거나 읽지 못함', kinds: ['진행', '오류'], region: 'role=status, 못 읽었으면 alert', again: '펼 때 한 번, 못 읽었으면 바꿔 끼움', verdict: '지킴', code: /h\('p', \{ class: this\.failed\.length \? 'nest-error' : 'cmp-status', role: this\.failed\.length \? 'alert' : 'status', \.\.\.SKIP \}/ },
  106: { what: '읽지 못한 값, 셈하지 못함, 재질의 이름이 비었거나 이미 있음', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 다시 그리며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'finish-error', role: 'alert', hidden: / },
  107: { what: '셈하는 중, 마감을 바꾸는 중, 기억하지 못함', kinds: ['진행', '결과'], region: 'role=status', again: '셈할 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(status\)\)/ },
  108: { what: '제안서를 만들지 못했거나, 보인 뒤 값을 고쳐 인쇄하지 않음', kinds: ['오류'], region: 'role=alert', again: '그때 다시 그리며, 다시 누르면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', role: 'alert', hidden: !this\.failed \}, this\.failed\)/ },
  109: { what: '제안서를 만드는 중, 모두 몇 쪽', kinds: ['진행', '수'], region: 'role=status', again: '인쇄할 때마다 한 번', verdict: '지킴', code: /h\('div', \{ class: 'pitch-said', role: 'status', / },
  // 616차 현장 벽에 맞추기
  110: { what: '가구와 벽을 재는 중이거나 재지 못함', kinds: ['진행', '오류'], region: 'role=status, 못 쟀으면 alert', again: '펼 때 한 번, 못 쟀으면 바꿔 끼움', verdict: '지킴', code: /failed\.length \? h\('p', \{ class: 'nest-error', role: 'alert', \.\.\.SKIP \}, \.\.\.mixNodes\(failed\)\) : h\('p', \{ class: 'cmp-status', role: 'status' \}/ },
  111: { what: '읽지 못한 길이, 짓지 못한 까닭', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 다시 그리며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'fit-error', role: 'alert', hidden: / },
  112: { what: '짓는 중, 기억함 · 더함 · 저장한 파일 · 모두 몇 쪽', kinds: ['진행', '결과', '수'], region: 'role=status', again: '누를 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status fit-said', role: 'status', / },
  113: { what: '들어가는지의 답', kinds: ['결과'], region: 'role=status', again: '칸을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: `cmp-status fit-sum\$\{/ },
  114: { what: '그림을 만들지 못함', kinds: ['오류'], region: 'role=alert', again: '그릴 때 바꿔 끼움', verdict: '지킴', code: /pics\.replaceChildren\(h\('p', \{ class: 'nest-error', role: 'alert' \}/ },
  // 617차 우리 장으로 벽 채우기
  115: { what: '보관한 장을 읽는 중', kinds: ['진행'], region: 'role=status', again: '펼 때 한 번, 읽으면 바꿔 끼움', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status' \}, '보관한 장을 읽는 중…'\)/ },
  116: { what: '읽지 못한 길이, 보관하거나 짓지 못한 까닭 · 보관하는 중 · 짓는 중, 보관함 · 더함 · 저장한 파일', kinds: ['진행', '결과', '오류'], region: 'role=alert와 곁의 role=status', again: '못 받았을 때 다시 그리며, 고치면 숨김. 누를 때마다 한 번', verdict: '지킴', code: /error: h\('p', \{ class: 'nest-error', id: 'run-error', role: 'alert', hidden: / },
  117: { what: '들어가지 않는다는 답', kinds: ['결과'], region: 'role=status', again: '칸을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status fit-sum fit-no', role: 'status' \}/ },
  // 619차 이름표의 QR
  118: { what: '이름표의 QR의 칸이 작아 읽히지 않을 수 있다는 것', kinds: ['결과'], region: 'role=status', again: '이름표의 칸을 고칠 때 글이 달라지면', verdict: '지킴', code: /const small = h\('p', \{ class: 'hint label-small', role: 'status', hidden: true, 'data-i18n-skip': '' \}\);/ },
  119: { what: 'QR을 읽는 자리의 말(준비하는 중, 비추세요, 읽지 못한 까닭)', kinds: ['진행', '결과', '오류'], region: 'role=status', again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)', verdict: '지킴', code: /private readonly said = h\('p', \{ class: 'shop-note scan-said', role: 'status' \}\);/ },
  120: { what: '이름표에서 찾은 한 장은 할 것을 모두 했다', kinds: ['결과'], region: 'role=status', again: '한 장을 열거나 마지막 단계를 표시했을 때', verdict: '지킴', code: /h\('p', \{ class: 'shop-note', role: 'status' \}, '이 한 장은 할 것을 모두 했습니다\.'\)/ },
  121: { what: '더할 단계의 이름을 받지 못한 까닭', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 더하면 다시 그린다', verdict: '지킴', code: /const why = h\('p', \{ class: 'nest-error', role: 'alert', hidden: true, id: 'shop-stage-error' \}\);/ },
  // 620차: 공정 시간과 납기
  122: { what: '셈하는 중이거나 셈하지 못함', kinds: ['진행', '오류'], region: 'role=status', again: '처음 펼 때 한 번, 셈하면 바꿔 끼움', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status' \}, this\.stuck \? / },
  123: { what: '다 되는 날을 셈하려면 무엇이 없는지', kinds: ['결과'], region: 'role=status', again: '칸을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('div', \{ role: 'status' \}, \.\.\.this\.lackText\(/ },
  124: { what: '다 되는 날과 약속한 날보다 늦는가', kinds: ['결과'], region: 'role=status', again: '〃', verdict: '지킴', code: /^\s*h\('div', \{ role: 'status' \},$/ },
  125: { what: '저장한 파일, 엑셀 파일을 만들지 못함', kinds: ['결과', '오류'], region: 'role=status', again: '누를 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.said\)\)/ },
  126: { what: '적은 어림과 실제로 걸린 시간, 견줄 어림이 없음', kinds: ['결과', '오류'], region: 'role=status', again: '적을 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.told\)\)/ },
  127: { what: '읽지 못했거나 범위를 벗어난 수', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /this\.error = h\('p', \{ class: 'nest-error', id: 'lead-error', role: 'alert', hidden: true/ },
  // 622차: 칠하기
  133: { what: '칠할 면을 재는 중이거나 셈하지 못함', kinds: ['진행', '오류'], region: 'role=status', again: '처음 펼 때 한 번, 재면 바꿔 끼움', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status' \}, this\.failed \? / },
  134: { what: '무엇을 고르면 넓이가 나오는지', kinds: ['결과'], region: 'role=status', again: '칸을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status' \}, '칠할 재질을 고르거나/ },
  135: { what: '한 번 칠할 넓이와 부품의 수', kinds: ['결과'], region: 'role=status', again: '〃', verdict: '지킴', code: /h\('div', \{ role: 'status' \}, p\(mix`한 번 칠할 넓이: / },
  136: { what: '저장한 파일, 엑셀 파일을 만들지 못함', kinds: ['결과', '오류'], region: 'role=status', again: '누를 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.said\)\)/ },
  137: { what: '읽지 못했거나 범위를 벗어난 수', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'paint-error', role: 'alert', hidden: true/ },
  // 623차: 문의 경첩과 쇼바
  138: { what: '저장한 파일, 붙여넣은 표에서 더한 줄과 읽지 못한 줄', kinds: ['결과'], region: 'role=status', again: '누를 때마다 한 번(다시 그린다)', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.said\)\);/ },
  139: { what: '문을 셈하지 못함', kinds: ['오류'], region: 'role=alert', again: '셈하지 못했을 때 한 번', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', role: 'alert' \}, FAILED\), said\]/ },
  140: { what: '문과 경첩을 찾는 중', kinds: ['진행'], region: 'role=status', again: '펼 때와 값을 고칠 때 한 번, 찾으면 바꿔 끼움', verdict: '지킴', code: /'문과 경첩을 찾는 중…'\), said\]/ },
  141: { what: '여닫거나 접는 문이 없음', kinds: ['결과'], region: 'role=status', again: '펼 때 한 번', verdict: '지킴', code: /'여닫거나 접는 문을 찾지 못했습니다\.'\), \.\.\.led, said\]/ },
  142: { what: '문의 수와 살필 문의 수', kinds: ['결과'], region: 'role=status', again: '값을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(joinMixed\(\[\[`여닫거나 접는 문 / },
  143: { what: '읽지 못했거나 범위를 벗어난 수', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'hinge-error', role: 'alert', hidden: true/ },
  // 624차: 라우터 프로그램
  144: { what: '라우터 프로그램의 조각을 받는 중', kinds: ['진행'], region: 'role=status', again: '펼 때 한 번, 받으면 바꿔 끼움', verdict: '지킴', code: /own\.replaceChildren\(h\('p', \{ class: 'cmp-status', role: 'status' \}, '받는 중…'\)\);/ },
  145: { what: '라우터 프로그램의 조각을 받지 못함', kinds: ['오류'], region: 'role=alert', again: '받지 못했을 때 한 번', verdict: '지킴', code: /'라우터 프로그램을 받지 못했습니다\.'\), again\)/ },
  146: { what: '프로그램을 지으려면 채울 것이 있음', kinds: ['결과'], region: 'role=status', again: '값을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /'프로그램을 지으려면 아래를 채우세요\.'\)/ },
  147: { what: '프로그램을 짓지 못함', kinds: ['오류'], region: 'role=alert', again: '짓지 못했을 때 한 번', verdict: '지킴', code: /'프로그램을 짓지 못했습니다\.'\)\];/ },
  148: { what: '프로그램을 짓는 중', kinds: ['진행'], region: 'role=status', again: '값을 고칠 때 한 번, 지으면 바꿔 끼움', verdict: '지킴', code: /'프로그램을 짓는 중…'\)\];/ },
  149: { what: '지은 프로그램의 수와 짓지 않은 것의 수', kinds: ['결과'], region: 'role=status', again: '값을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(joinMixed\(\[\[`지은 프로그램 / },
  150: { what: '저장한 프로그램의 이름', kinds: ['결과'], region: 'role=status', again: '누를 때마다 한 번', verdict: '지킴', code: /class: 'cmp-status route-said', role: 'status'/ },
  151: { what: '읽지 못했거나 범위를 벗어난 값', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: this\.id, role: 'alert', hidden: true/ },
  // 625차: 콘센트와 전선 구멍, 서랍과 레일
  152: { what: '구멍을 낼 판을 찾는 중, 찾지 못함', kinds: ['진행', '오류'], region: 'role=status(까닭은 role=alert)', again: '펼 때 한 번, 찾으면 바꿔 끼움', verdict: '지킴', code: /role: 'alert', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.failed\)\) : h\('p', \{ class: 'cmp-status', role: 'status' \}, '구멍을 낼 판을 찾는 중…'\)/ },
  153: { what: '구멍을 낼 판이 없음', kinds: ['결과'], region: 'role=status', again: '펼 때 한 번', verdict: '지킴', code: /'구멍을 낼 판을 찾지 못했습니다\.'\)\)/ },
  154: { what: '읽지 못한 길이와 뚫지 못한 구멍의 수, 여러 현장에 더함', kinds: ['오류', '결과'], region: 'role=alert(더한 것은 role=status)', again: '못 받았을 때와 누를 때마다 채우며, 고치면 숨김', verdict: '지킴', code: /error: h\('p', \{ class: 'nest-error', id: 'hole-error', role: 'alert', hidden: true, \.\.\.SKIP \}\), said: h\('p', \{ class: 'cmp-status', role: 'status'/ },
  155: { what: '저장한 파일, 붙여넣은 표에서 더한 줄과 읽지 못한 줄, 발주 목록에 넣음', kinds: ['결과'], region: 'role=status', again: '누를 때마다 한 번(다시 그린다)', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.said\)\);/ },
  156: { what: '서랍을 셈하지 못함', kinds: ['오류'], region: 'role=alert', again: '셈하지 못했을 때 한 번', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', role: 'alert' \}, FAILED\), said\]/ },
  157: { what: '서랍과 레일을 찾는 중', kinds: ['진행'], region: 'role=status', again: '펼 때와 값을 고칠 때 한 번, 찾으면 바꿔 끼움', verdict: '지킴', code: /'서랍과 레일을 찾는 중…'\), said\]/ },
  158: { what: '서랍이 없음', kinds: ['결과'], region: 'role=status', again: '펼 때 한 번', verdict: '지킴', code: /'서랍을 찾지 못했습니다\.'\)/ },
  159: { what: '서랍의 수와 살필 서랍의 수', kinds: ['결과'], region: 'role=status', again: '값을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(joinMixed\(\[\[`서랍 / },
  160: { what: '읽지 못했거나 범위를 벗어난 수', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'rail-error', role: 'alert', hidden: true/ },
  // 626차: 가구마다 확인
  161: { what: '저마다의 화면에서 답을 모으는 중, 저장한 파일', kinds: ['진행', '결과'], region: 'role=status', again: '펼 때와 값을 고칠 때 한 번, 다 모으면 비움. 저장할 때마다 한 번', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.busy \? / },
  // 627차: 상판을 나누고 잇기
  162: { what: '상판을 찾는 중, 찾지 못함', kinds: ['진행', '오류'], region: 'role=status(까닭은 role=alert)', again: '펼 때 한 번, 찾으면 바꿔 끼움', verdict: '지킴', code: /role: 'alert', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.failed\)\) : h\('p', \{ class: 'cmp-status', role: 'status' \}, '상판을 찾는 중…'\)/ },
  163: { what: '누운 판 가운데 긴 것이 없음', kinds: ['결과'], region: 'role=status', again: '펼 때 한 번', verdict: '지킴', code: /`누운 판 가운데 \$\{this\.len\(LONG\)\}보다 긴 것이 없습니다\.`\)\)/ },
  164: { what: '읽지 못한 수와 나누지 못한 까닭, 자리를 찾는 중 · 나누는 중 · 저장한 파일', kinds: ['오류', '진행', '결과'], region: 'role=alert(진행과 결과는 role=status)', again: '못 받았을 때와 누를 때마다 채우며, 고치면 숨김', verdict: '지킴', code: /error: h\('p', \{ class: 'nest-error', id: 'top-error', role: 'alert', hidden: true, \.\.\.SKIP \}\), said: h\('p', \{ class: 'cmp-status', role: 'status'/ },
  // 628차 함께 고치는 것
  165: { what: '벽에 맞추기 · 구멍 · 상판 나누기를 차례로 짓는 중', kinds: ['진행'], region: 'role=status', again: '고침마다 그 이름의 줄이 바뀌고, 다 지으면 비운다', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status' \}, linking \? '차례로 짓는 중…' : ''\)/ },
  166: { what: '하지 못한 고침이 있어 그 앞까지만 지었음', kinds: ['오류'], region: 'role=alert', again: '멈췄을 때 한 번(탭을 다시 그릴 때마다 새 칸), 다시 지으면 없어짐', verdict: '지킴', code: /stuck \? \[h\('p', \{ class: 'nest-error', role: 'alert' \}, '하지 못한 것이 있어/ },
  // 630차: 가전이 들어갈 자리
  167: { what: '칸에 놓아 보는 중, 표에서 읽은 가전과 읽지 못한 값, 저장한 파일', kinds: ['진행', '결과'], region: 'role=status', again: '펼 때와 값을 고칠 때 한 번, 다 셈하면 비움. 읽거나 저장할 때마다 한 번', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.busy \? \['칸에 놓아 보는 중…'\]/ },
  168: { what: '칸을 살피지 못함', kinds: ['오류'], region: 'role=alert', again: '셈하지 못했을 때 한 번', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', role: 'alert' \}, FAILED\), said\]/ },
  169: { what: '넣을 곳과 맞지 않는 것, 보지 않은 것이 있는 것의 수', kinds: ['결과'], region: 'role=status', again: '값을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(joinMixed\(\[\[`넣을 곳 / },
  170: { what: '읽지 못했거나 범위를 벗어난 수', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'niche-error', role: 'alert', hidden: true/ },
  // 631차: 벽에 다는 장의 고정
  171: { what: '고정을 셈하는 중, 저장한 파일, DXF를 만들지 못한 까닭', kinds: ['진행', '결과'], region: 'role=status', again: '펼 때와 값을 고칠 때 한 번, 다 셈하면 비움. 저장할 때마다 한 번', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(this\.busy \? \['고정을 셈하는 중…'\]/ },
  172: { what: '벽에 다는 장을 셈하지 못함', kinds: ['오류'], region: 'role=alert', again: '셈하지 못했을 때 한 번', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', role: 'alert' \}, FAILED\), said\]/ },
  173: { what: '셈한 장과 모자란 것, 값이 빈 것, 보지 않은 것이 있는 것의 수', kinds: ['결과'], region: 'role=status', again: '값을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(joinMixed\(\[\[`셈한 것 / },
  174: { what: '읽지 못했거나 범위를 벗어난 수와 각재의 자리', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'hang-error', role: 'alert', hidden: true/ },
  // 632차: 가구 속의 조명
  175: { what: '조명을 셈하는 중, 홈과 구멍을 내는 중, 모음에 더함', kinds: ['진행', '결과'], region: 'role=status', again: '펼 때와 값을 고칠 때 한 번, 다 셈하면 비움. 더할 때마다 한 번', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(busy === 'look'/ },
  176: { what: '셈하거나 짓지 못함, 부딪히거나 빈 값이 있어 열지 않음', kinds: ['오류'], region: 'role=alert', again: '못 했을 때 한 번', verdict: '지킴', code: /const wrong = failed\.length \? \[h\('p', \{ class: 'nest-error', role: 'alert', \.\.\.SKIP \}/ },
  177: { what: '조명의 토막과 용량, 부딪히거나 빈 것이 있는지', kinds: ['결과'], region: 'role=status', again: '값을 고칠 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(joinMixed\(\[\[`조명 / },
  178: { what: '읽지 못했거나 범위를 벗어난 수', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'light-error', role: 'alert', hidden: true/ },
  // 633차: 위에서 놓는 인덕션과 개수대
  179: { what: '기구의 자리를 셈하는 중, 구멍을 내는 중, 모음에 더함', kinds: ['진행', '결과'], region: 'role=status', again: '펼 때와 값을 고칠 때 한 번, 다 셈하면 비움. 더할 때마다 한 번', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(busy === 'look'/ },
  180: { what: '셈하거나 짓지 못함, 걸리거나 빈 값이 있어 열지 않음', kinds: ['오류'], region: 'role=alert', again: '못 했을 때 한 번', verdict: '지킴', code: /const wrong = failed\.length \? \[h\('p', \{ class: 'nest-error', role: 'alert', \.\.\.SKIP \}/ },
  181: { what: '읽지 못했거나 범위를 벗어난 수', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'drop-error', role: 'alert', hidden: true/ },
  // 634차: 이어진 장의 폭 나누기
  182: { what: '줄을 찾는 중, 짓는 중, 모음에 더함, 받은 CSV의 이름', kinds: ['진행', '결과'], region: 'role=status', again: '펼 때와 지을 때 한 번, 끝나면 비움. 더하거나 받을 때마다 한 번', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(busy === 'look'/ },
  183: { what: '줄을 읽거나 짓지 못함, 지을 수 없는 것이 있어 열지 않음', kinds: ['오류'], region: 'role=alert', again: '못 했을 때 한 번', verdict: '지킴', code: /const wrong = failed\.length \? \[h\('p', \{ class: 'nest-error', role: 'alert', \.\.\.SKIP \}/ },
  184: { what: '읽지 못했거나 범위를 벗어난 수', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'row-error', role: 'alert', hidden: true/ },
  // 636차: 앞판의 줄과 틈 맞추기
  187: { what: '앞판을 읽는 중, 짓는 중, 모음에 더함', kinds: ['진행', '결과'], region: 'role=status', again: '펼 때와 지을 때 한 번, 끝나면 비움. 더할 때마다 한 번', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}/ },
  188: { what: '앞판을 읽거나 짓지 못함, 지을 수 없는 것이 있어 열지 않음', kinds: ['오류'], region: 'role=alert', again: '못 했을 때 한 번', verdict: '지킴', code: /const wrong = failed\.length \? \[h\('p', \{ class: 'nest-error', role: 'alert', \.\.\.SKIP \}/ },
  189: { what: '읽지 못했거나 범위를 벗어난 수', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'front-error', role: 'alert', hidden: true/ },
  // 638차: 장 안의 선반 · 서랍 · 칸막이
  193: { what: '장을 읽는 중, 짓는 중, 모음에 더함', kinds: ['진행', '결과'], region: 'role=status', again: '펼 때와 지을 때 한 번, 끝나면 비움. 더할 때마다 한 번', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}/ },
  194: { what: '장을 읽거나 짓지 못함, 지을 수 없는 것이 있어 열지 않음', kinds: ['오류'], region: 'role=alert', again: '못 했을 때 한 번', verdict: '지킴', code: /const wrong = failed\.length \? \[h\('p', \{ class: 'nest-error', role: 'alert', \.\.\.SKIP \}/ },
  195: { what: '읽지 못했거나 범위를 벗어난 수', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'inside-error', role: 'alert', hidden: true/ },
  // 637차: 짠 문의 홈과 장부
  190: { what: '문을 읽는 중, 짓는 중, 모음에 더함', kinds: ['진행', '결과'], region: 'role=status', again: '펼 때와 지을 때 한 번, 끝나면 비움. 더할 때마다 한 번', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}/ },
  191: { what: '문을 읽거나 짓지 못함, 지을 수 없는 것이 있어 열지 않음', kinds: ['오류'], region: 'role=alert', again: '못 했을 때 한 번', verdict: '지킴', code: /const wrong = failed\.length \? \[h\('p', \{ class: 'nest-error', role: 'alert', \.\.\.SKIP \}/ },
  192: { what: '읽지 못했거나 범위를 벗어난 수', kinds: ['오류'], region: 'role=alert', again: '못 받았을 때 채우며, 고치면 숨김', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'door-error', role: 'alert', hidden: true/ },
  // 635차: SketchUp으로 되돌리기
  185: { what: '파일을 만들고 다시 읽는 중, 저장한 파일의 이름', kinds: ['진행', '결과'], region: 'role=status', again: '만들 때 한 번, 끝나면 비움. 저장할 때마다 한 번', verdict: '지킴', code: /const said = h\('p', \{ class: 'cmp-status', role: 'status', \.\.\.SKIP \}, \.\.\.mixNodes\(busy \? \[/ },
  186: { what: '만들지 못함, 다시 읽은 것이 다름, 달라진 가구가 없음', kinds: ['오류'], region: 'role=alert', again: '못 했을 때 한 번', verdict: '지킴', code: /\.\.\.\(failed\.length \? \[h\('p', \{ class: 'nest-error', role: 'alert', \.\.\.SKIP \}/ },
  // 621차: 다시 만들기
  128: { what: '원판의 칸이 잘못되어 고를 수 없음', kinds: ['오류'], region: 'role=alert', again: '열 때 한 번', verdict: '지킴', code: /h\('p', \{ class: 'shop-note', role: 'alert' \}, base\.why\)/ },
  129: { what: '왜 다시 만드는지 고르지 않음, 다시 살 수를 읽지 못함', kinds: ['오류'], region: 'role=alert', again: '누를 때마다 한 번(다시 그린다)', verdict: '지킴', code: /h\('p', \{ class: 'nest-error', id: 'redo-error', role: 'alert', hidden: / },
  130: { what: '새 원판에도 들지 않는 크기', kinds: ['오류'], region: 'role=alert', again: '열 때나 짝까지 고를 때 한 번', verdict: '지킴', code: /h\('p', \{ class: 'shop-note', role: 'alert' \}, bar \? '새 원재/ },
  131: { what: '닿은 철물을 찾는 중', kinds: ['진행'], region: 'role=status', again: '열 때 한 번, 찾으면 바꿔 끼움', verdict: '지킴', code: /h\('p', \{ class: 'hint', role: 'status' \}, '이 부품에 닿은 철물을 찾는 중…'\)/ },
  132: { what: '몇 번 장에서 켜는지', kinds: ['결과'], region: 'role=status', again: '다시 만들 때 한 번', verdict: '지킴', code: /h\('p', \{ class: 'shop-note', role: 'status' \}, this\.isBar\(/ },
  // 603차
  66: {
    what: '조립 설명서의 차례를 정하지 못한 까닭, 그림을 만들지 못한 까닭',
    kinds: ['오류'],
    region: 'role=alert',
    again: '숨겼다가 까닭이 생길 때 보임',
    verdict: '지킴',
    code: /h\('p', \{ class: 'nest-error', role: 'alert', hidden: true \}\),$/,
  },
  67: {
    what: '조립 차례를 정하는 중, 단계의 수와 방금 고친 것, 길이 막힌 단계의 수',
    kinds: ['결과', '진행', '수'],
    region: 'role=status',
    again: '글이 달라질 때만(같은 글이면 다시 넣지 않음)',
    verdict: '지킴',
    code: /h\('div', \{ class: 'step-said', role: 'status', \.\.\.SKIP \}\)/,
  },
};

/** src의 알림 칸 자리 — 파일(src 기준) → 표 줄(파일 안 차례) */
const FILES: Record<string, number[]> = {
  'app/apartview.ts': [42],
  'app/sizeview.ts': [43, 44],
  'app/packview.ts': [45, 46],
  'app/furnview.ts': [47, 48],
  'app/keepview.ts': [49],
  'app/recut.ts': [50],
  'app/remakeview.ts': [128, 129, 130, 131, 132],
  'app/goodsview.ts': [51, 52, 53],
  'app/costview.ts': [55, 54, 56],
  'app/orderview.ts': [57, 58],
  'app/ordersample.ts': [59],
  'app/sheetsview.ts': [60, 61],
  'app/shopview.ts': [62, 63, 64, 99, 100, 80, 81, 87, 88, 120, 121, 65],
  'app/stepview.ts': [66, 67],
  'app/checkview.ts': [68, 69, 70],
  'app/installview.ts': [82, 83, 84, 85, 86],
  'app/poolview.ts': [89, 90, 91],
  'app/stockview.ts': [92, 93, 94],
  'app/matchview.ts': [95, 96],
  'app/setsview.ts': [101, 102],
  'app/resizeview.ts': [103, 104],
  'app/finishview.ts': [105, 106, 107],
  'app/proposalview.ts': [108, 109],
  'app/fitview.ts': [110, 111, 112, 113, 114],
  'app/runview.ts': [115, 116, 117],
  'app/loadview.ts': [76, 77, 78, 79],
  'app/leadview.ts': [122, 123, 124, 125, 126, 127],
  'app/paintview.ts': [133, 134, 135, 136, 137],
  'app/hingeview.ts': [138, 139, 140, 141, 142, 143],
  'app/routeview.ts': [146, 147, 148, 149, 150, 151],
  'app/holeview.ts': [152, 153, 154],
  'app/railview.ts': [155, 156, 157, 158, 159, 160],
  'app/surveyview.ts': [161],
  'app/topview.ts': [162, 163, 164],
  'app/nicheview.ts': [167, 168, 169, 170],
  'app/hangview.ts': [171, 172, 173, 174],
  'app/lightview.ts': [175, 176, 177, 178],
  'app/dropview.ts': [179, 180, 181],
  'app/rowview.ts': [182, 183, 184],
  'app/frontview.ts': [187, 188, 189],
  'app/insideview.ts': [193, 194, 195],
  'app/doorview.ts': [190, 191, 192],
  'app/backview.ts': [185, 186],
  'app/quoteview.ts': [71, 72, 73, 74, 75],
  'app/app.ts': [1, 2, 3, 4, 5, 6],
  'app/attrview.ts': [7],
  'app/barview.ts': [35, 36, 37],
  'app/compareview.ts': [18, 19],
  'app/drawview.ts': [40, 41],
  'app/edgeview.ts': [33, 34],
  'app/exporter.ts': [8],
  'app/exportmesh.ts': [17],
  'app/infotab.ts': [9, 10],
  'app/joinview.ts': [26],
  'app/keypick.ts': [11],
  'app/labelview.ts': [27, 28, 118],
  'app/scan.ts': [119],
  'app/measure.ts': [12],
  'app/nestview.ts': [97, 98, 23, 24, 25, 144, 145],
  'app/openurl.ts': [16],
  'app/panel.ts': [13, 14],
  'app/platesview.ts': [165, 166, 21, 22],
  'app/printscale.ts': [20],
  'app/vcb.ts': [15],
  'app/versusview.ts': [29, 30, 31, 32],
  'app/worksview.ts': [38, 39],
};

const SRC = resolve(__dirname, '../../src');
const ROWS = Array.from({ length: 195 }, (_, i) => i + 1);
/** 알림 칸을 두는 글: aria-live 속성·role status/alert/log(h() 속성·setAttribute·HTML 글·속성 대입) */
const MARK = /['"]aria-live['"]|\baria-live=|\bariaLive\b|\brole[:=] *[^,;}\n]*['"](?:status|alert|log)['"]|setAttribute\(['"]role['"], *['"](?:status|alert|log)['"]\)|\.role = ['"](?:status|alert|log)['"]/;
/** 291차: 있는 알림 칸의 aria-live 끄고 켜기(setAttribute·removeAttribute — 칸을 새로 두지 않음) */
const TOGGLE = /\b(?:set|remove)Attribute\(['"]aria-live['"]/;
/** 주석을 뺀 소스 글(줄 차례는 그대로) */
const code = decomment;
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');

describe('247차 감사 표 — 알림 칸 자리(소스 글)', () => {
  it('src에서 알림 칸을 두는 자리가 모두 표(FILES)에 들고 그 줄이 갈래·칸·거듭 알림 판정을 가진다 — 새 자리는 표에 더해야 통과', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    expect(files.length).toBeGreaterThan(40);
    const found: Record<string, string[]> = {};
    const toggles: Record<string, number> = {};
    for (const f of files) {
      const all = code(read(f)).split('\n');
      const lines = all.filter((l) => MARK.test(l) && !TOGGLE.test(l));
      if (lines.length) found[f] = lines;
      const t = all.filter((l) => TOGGLE.test(l)).length;
      if (t) toggles[f] = t;
    }
    expect(Object.fromEntries(Object.entries(found).map(([f, l]) => [f, l.length]))).toEqual(Object.fromEntries(Object.entries(FILES).map(([f, rows]) => [f, rows.length])));
    for (const [f, rows] of Object.entries(FILES)) rows.forEach((n, i) => expect(found[f]?.[i], `표 ${n}번 줄 — ${f}`).toMatch(LIVE[n]!.code));
    // 291차: 있는 알림 칸의 aria-live 끄고 켜기(새 칸이 아님 — 표 밖)는 여기서 센다: 측정 띠 결과 글(패널을 연 동안 끔) 1·찾은 수(칠 때 끔·멈추면 켬) 2·툴팁(바뀌면 끔·멈추면 켬) 2.
    // 294차: 가상 커서 알림 칸(표 11번 — 키를 누른 채 되풀이 동안 끔·되풀이가 멈추면 켬·한 번 누름에 켬) 3.
    // 322차: 패널 아래 띠(표 14번 — 장면 재생 동안 끔·멈추면 켬, app.ts renderSceneTabs — motion322) 1 더해 app.ts 2
    // 468차: 상태 줄 고른 것 칸(카메라 띠가 고른 것 카드 자리를 쓰고 패널도 닫혔을 때만 켬·그 밖은 끔, app.ts refreshSelBar — selannounce468) 1 더해 app.ts 3
    expect(toggles).toEqual({ 'app/app.ts': 3, 'app/infotab.ts': 2, 'app/keypick.ts': 3, 'app/measure.ts': 2 });
    // 표 줄: 1~15가 자리마다 하나씩, 줄마다 글 갈래·칸·거듭 알림 판정
    expect(Object.keys(LIVE).map(Number)).toEqual(ROWS);
    expect(
      Object.values(FILES)
        .flat()
        .sort((a, b) => a - b),
    ).toEqual(ROWS);
    for (const [n, r] of Object.entries(LIVE)) expect(r.kinds.length > 0 && !!r.what && !!r.region && !!r.again, n).toBe(true);
    // 셈: 고침 5(여는 중 덮개 — 247차, 측정 띠 결과 글·고른 것 카드 글·패널 아래 띠 — 251차 putLive, 툴팁 — 291차)·지킴 10·둠 0, 갈래 결과 8·진행 2·오류 4·수 2(알림 상자는 결과·오류 둘)
    const by = (v: Verdict): number => Object.values(LIVE).filter((r) => r.verdict === v).length;
    // 유입 ④-1: 16(「주소로 열기」 창 까닭 글) 지킴·오류 +1
    // 559차: 17(3D 파일 저장 창 상태) 지킴·결과 +1·진행 +1
    // 561차: 18(견주기 탭 상태)·19(지금 차례)·20(축척 알림) 지킴 +3, 결과 +2·진행 +1·오류 +2·수 +1
    // 563차: 21(판 부품 탭 상태)·22(저장한 파일) 지킴 +2, 결과 +2·진행 +1·오류 +1
    // 565차: 23(재단 배치의 까닭)·24(상태)·25(저장한 파일) 지킴 +3, 결과 +2·진행 +1·오류 +1
    // 571차: 26(붙는 자리의 저장한 파일)·27(이름표 용지의 까닭)·28(이름표의 장수) 지킴 +3, 결과 +2·오류 +1
    // 572차: 29(견주는 중)·30(갈래마다의 수)·31(다른 부품 없음·까닭)·32(저장한 파일) 지킴 +4, 결과 +3·진행 +1·오류 +1
    // 575차: 33(재단 크기를 셈한 수)·34(테이프 두께의 까닭) 지킴 +2, 결과 +1·오류 +1
    // 586차: 38(가공을 더한 부품 수)·39(저장한 파일) 지킴 +2, 결과 +2
    // 593차: 49(이 파일에서 고친 것) 지킴 +1, 결과 +1
    // 595차: 50(이미 자른 개수의 까닭) 지킴 +1, 오류 +1
    // 591차: 45(작업 묶음의 까닭)·46(상태) 지킴 +2, 결과 +1·진행 +1·오류 +1
    // 590차: 43(치수 도면의 까닭)·44(상태) 지킴 +2, 결과 +1·진행 +1·오류 +1
    // 589차: 42(조립 그림의 까닭) 지킴 +1, 오류 +1
    // 588차: 40(가공 도면의 까닭)·41(도면을 만들 부품의 수) 지킴 +2, 결과 +1·오류 +1
    // 596차: 51 ~ 53(철물 목록) 지킴 +3, 결과 +2 · 진행 +1 · 오류 +1 · 수 +1
    // 598차: 54 ~ 56(재료비 셈) 지킴 +3, 결과 +2 · 오류 +1 · 수 +1
    // 599차: 57 · 58(재단 의뢰표) 지킴 +2, 결과 +2 · 수 +1
    // 600차: 59(업체 견본) · 60 · 61(도면 한 벌) 지킴 +3, 결과 +2 · 진행 +1 · 오류 +1 · 수 +2
    // 601차: 62 ~ 65(작업장 화면) 지킴 +4, 결과 +2 · 진행 +1 · 오류 +1 · 수 +2
    // 603차: 66 · 67(조립 설명서) 지킴 +2, 결과 +1 · 진행 +1 · 오류 +1 · 수 +1
    // 605차: 71 ~ 75(견적서) 지킴 +5, 결과 +3 · 진행 +2 · 오류 +2 · 수 +1
    // 606차: 76 ~ 81(포장과 출고, 작업장 화면의 묶음) 지킴 +6, 결과 +2 · 진행 +2 · 오류 +3 · 수 +1
    // 604차: 68 ~ 70(만들기 전 점검) 지킴 +3, 결과 +2 · 진행 +1 · 오류 +1 · 수 +1
    // 608차: 82 ~ 88(설치도, 작업장 화면의 설치할 것) 지킴 +7, 결과 +1 · 진행 +1 · 오류 +4 · 수 +1
    // 609차: 89 ~ 91(여러 현장 함께 재단) 지킴 +3, 결과 +1 · 진행 +1 · 오류 +2
    // 610차: 92 ~ 94(가진 재료와 발주) 지킴 +3, 결과 +2 · 오류 +1
    // 620차: 122 ~ 127(공정 시간과 납기) 지킴 +6, 결과 +4 · 진행 +1 · 오류 +4
    // 617차: 115 ~ 117(우리 장으로 벽 채우기) 지킴 +3, 결과 +2 · 진행 +2 · 오류 +1
    // 616차: 110 ~ 114(현장 벽에 맞추기) 지킴 +5, 결과 +2 · 진행 +2 · 오류 +3 · 수 +1
    // 611차: 95 · 96(나란한 문짝의 무늬 잇기) 지킴 +2, 결과 +1 · 진행 +1 · 오류 +1
    // 622차: 133 ~ 137(칠하기) 지킴 +5, 결과 +3 · 진행 +1 · 오류 +3
    // 623차: 138 ~ 143(문의 경첩과 쇼바) 지킴 +6, 결과 +3 · 진행 +1 · 오류 +2
    // 624차: 144 ~ 151(라우터 프로그램) 지킴 +8, 결과 +3 · 진행 +2 · 오류 +3
    // 625차: 152 ~ 160(콘센트와 전선 구멍, 서랍과 레일) 지킴 +9, 결과 +5 · 진행 +2 · 오류 +4
    // 621차: 128 ~ 132(다시 만들기) 지킴 +5, 결과 +1 · 진행 +1 · 오류 +3
    // 626차: 161(가구마다 확인) 지킴 +1, 결과 +1 · 진행 +1
    // 627차: 162 ~ 164(상판을 나누고 잇기) 지킴 +3, 결과 +2 · 진행 +2 · 오류 +2
    // 628차: 165 · 166(함께 고치는 것) 지킴 +2, 진행 +1 · 오류 +1
    // 633차: 179 ~ 181(위에서 놓는 인덕션과 개수대) 지킴 +3, 결과 +1 · 진행 +1 · 오류 +2
    // 634차: 182 ~ 184(이어진 장의 폭 나누기) 지킴 +3, 결과 +1 · 진행 +1 · 오류 +2
    // 638차: 193 ~ 195(장 안의 선반 · 서랍 · 칸막이) 지킴 +3, 결과 +1 · 진행 +1 · 오류 +2
    // 637차: 190 ~ 192(짠 문의 홈과 장부) 지킴 +3, 결과 +1 · 진행 +1 · 오류 +2
    // 636차: 187 ~ 189(앞판의 줄과 틈 맞추기) 지킴 +3, 결과 +1 · 진행 +1 · 오류 +2
    // 635차: 185 · 186(SketchUp으로 되돌리기) 지킴 +2, 결과 +1 · 진행 +1 · 오류 +1
    expect([by('고침'), by('지킴'), by('둠')]).toEqual([5, 190, 0]);
    expect(ROWS.filter((n) => LIVE[n]!.verdict === '고침')).toEqual([2, 3, 5, 12, 14]);
    const kind = (k: Kind): number => Object.values(LIVE).filter((r) => r.kinds.includes(k)).length;
    expect([kind('결과'), kind('진행'), kind('오류'), kind('수')]).toEqual([100, 53, 89, 20]);
    // 주석 속 글(role=status 등 — 따옴표 없음)은 세지 않고, 주석을 빼도 줄 차례는 그대로다
    expect(code("// role=status·aria-live\nconst a = 1; // 'aria-live'")).not.toMatch(MARK);
    expect(code('/* a\nb */x').split('\n')).toEqual(['', 'x']);
  });

  it('247차 고친 자리: 여는 중 덮개는 알림 칸이 아니고 제목 칸만 알림 칸이며, setBusy는 새로 뜰 때·제목이 바뀔 때만 제목 마디를 넣는다 — 측정값 칸 말풍선은 한 마디에 role=status와 aria-live', () => {
    const app = read('app/app.ts');
    /** `const <이름> = h(` 호출 하나의 원본(괄호 짝까지 — ui.test 45차 꼴) */
    const call = (src: string, name: string): string => {
      const at = src.indexOf(`const ${name} = h(`);
      expect(at, name).toBeGreaterThan(0);
      let depth = 0;
      for (let i = src.indexOf('(', at); i < src.length; i++) {
        if (src[i] === '(') depth++;
        else if (src[i] === ')' && --depth === 0) return src.slice(at, i + 1);
      }
      return '';
    };
    const busy = call(app, 'busy');
    expect(busy).toContain(`{ class: 'busy', hidden: true },`);
    expect(busy).not.toMatch(MARK);
    expect(call(app, 'busyTitle')).toContain(`'aria-live': 'polite'`);
    const setBusy = app.slice(app.indexOf('  private setBusy('), app.indexOf('  private showNotice('));
    expect(setBusy).toMatch(/\n\s*const was = this\.busy;\n/);
    expect(setBusy).toMatch(/if \(!was \|\| JSON\.stringify\(head\) !== JSON\.stringify\(this\.busyHead\)\) e\.busyTitle\.replaceChildren\(\.\.\.mixNodes\(\(this\.busyHead = head\)\)\);/);
    expect(setBusy.match(/busyTitle\.replaceChildren\(/g)).toHaveLength(1);
    // 단계·%는 보이는 글(알림 칸 밖)과 진행 막대 값 — 353차: 실제로 바뀐 것만 쓰고, 길이를 모르는 단계(fraction < 0)는 값·% 없이(progress353)
    expect(setBusy).toContain("else bar.setAttribute('aria-valuenow', now);");
    expect(setBusy).toContain('const text = pct < 0 ? stage : `${stage} · ${pct}%`;');
    expect(setBusy).toContain('if (text !== this.busyText) e.busyStage.textContent = this.busyText = text;');
    // 언어를 바꾸면 떠 있는 덮개 제목을 새 언어로(바뀐 글 — 그대로)
    expect(app).toContain('if (this.busy) this.els.busyTitle.replaceChildren(...mixNodes(this.busyHead));');
    // 측정값 칸 말풍선: 알림 칸 표시가 한 h() 호출(한 마디)에 둘 — 그 파일의 알림 칸 자리는 그 하나
    const vcb = code(read('app/vcb.ts'));
    expect(vcb.split('\n').filter((l) => MARK.test(l))).toHaveLength(1);
    expect(vcb).toMatch(LIVE[15]!.code);
  });
});

// ───────────────────────── 앱 틀(가짜 해석 워커 손님) ─────────────────────────

/** 시험에서 보는 앱 안쪽 */
interface Inner {
  els: { busy: HTMLElement; busyTitle: HTMLElement; busyStage: HTMLElement; busyBar: HTMLElement; notice: HTMLElement };
  client: { open: (name: string, file: Blob, progress?: (fraction: number, stage: string) => void) => Promise<unknown>; cancel: () => void };
  vcb: { el: HTMLElement; input: HTMLInputElement };
  openFile(file: File): Promise<void>;
}

/** 끝나지 않는 받기(앱이 기다리지 않고 받는 조각 — 시험이 끝난 뒤 돌지 않는다) */
const never = <T>(): Promise<T> => new Promise<T>(() => {});
let mod: AppModule;
beforeAll(async () => {
  vi.resetModules();
  vi.doMock('../../src/app/core', async (importOriginal) => ({ ...(await importOriginal<CoreModule>()), loadViewerCore: never, loadMeasure: never, loadRelease: never }));
  mod = await import('../../src/app/app');
});
afterAll(() => {
  vi.doUnmock('../../src/app/core');
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function mount(): { root: HTMLElement; a: Inner } {
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new mod.SkpViewerApp(root);
  app.mount();
  return { root, a: app as unknown as Inner };
}

const LIVE_SEL = '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]';

/** 알림 칸 안(칸 자신 포함)의 바뀜 기록 → 「칸 class: 그때 칸 글」 — 앞서 받은 기록은 버리고 그 뒤 것만 */
function liveChanges(root: HTMLElement): () => string[] {
  const obs = new MutationObserver(() => {});
  obs.observe(root, { subtree: true, childList: true, characterData: true });
  return () =>
    obs.takeRecords().flatMap((r) => {
      const t = r.target;
      const el = (t instanceof Element ? t : t.parentElement)?.closest(LIVE_SEL);
      return el ? [`${el.className}: ${el.textContent}`] : [];
    });
}

describe('247차: 여는 중 덮개 — 알림 칸은 제목 하나, 진행 알림마다 거듭 넣지 않음(실제 앱 틀·파일 열기)', () => {
  it('파일을 열면 제목 「a.skp 여는 중…」이 알림 칸에 한 번 들고, 진행 알림(단계·%)이 이어 와도 알림 칸은 바뀌지 않는다 — 단계·%는 보이는 글과 진행 막대 값, 덮개가 숨었다 다시 열면 다시 한 번', async () => {
    const { root, a } = mount();
    const opens: { progress: (fraction: number, stage: string) => void; reject: (e: Error) => void }[] = [];
    a.client.open = (_name, _file, progress) => new Promise((_, reject) => void opens.push({ progress: progress!, reject }));
    a.client.cancel = () => {};
    const said = liveChanges(root);
    const busySaid = (): string[] => said().filter((s) => s.startsWith('busy'));
    // ① 열기 시작(openBlob 첫 setBusy — 해석 준비 중): 제목 칸에 한 번
    const first = a.openFile(new File([new Uint8Array(16)], 'a.skp'));
    expect(a.els.busy.hidden).toBe(false);
    expect(busySaid()).toEqual(['busy-title: a.skp 여는 중…']);
    const node = a.els.busyTitle.firstChild;
    // ② 해석 워커의 진행 알림(40 ms마다·새 단계는 곧바로 — progress.ts) 다섯: 알림 칸은 그대로(제목 마디도 같은 것), 보이는 단계·%·진행 막대 값만 바뀜
    const p = opens[0]!.progress;
    p(0.02, '그림 꺼내는 중');
    p(0.1, '모형 요소 읽는 중');
    p(0.3, '모형 요소 읽는 중');
    p(0.6, '모형 요소 읽는 중');
    p(0.97, '무늬 그림 손질하는 중');
    expect(busySaid()).toEqual([]);
    expect(a.els.busyTitle.firstChild).toBe(node);
    expect(a.els.busyTitle.textContent).toBe('a.skp 여는 중…');
    expect(a.els.busyStage.textContent).toBe('무늬 그림 손질하는 중 · 97%');
    expect(a.els.busyBar.parentElement!.getAttribute('aria-valuenow')).toBe('97');
    expect(a.els.busyStage.closest(LIVE_SEL)).toBeNull();
    expect(a.els.busyBar.closest(LIVE_SEL)).toBeNull();
    // ③ 열지 못함: 덮개가 숨고 알림 상자(role=alert)가 오류를 알린다 — 덮개 알림 칸은 그대로
    opens[0]!.reject(new Error('x'));
    await first;
    expect(a.els.busy.hidden).toBe(true);
    expect(busySaid()).toEqual([]);
    expect(a.els.notice.hidden).toBe(false);
    expect(a.els.notice.querySelector('.notice-text b')!.textContent).toBe('"a.skp" 파일을 열지 못했습니다');
    // ④ 같은 파일을 다시 열면(숨었던 덮개가 새로 뜸) 같은 제목도 다시 한 번, 진행 알림은 그대로 조용
    const again = a.openFile(new File([new Uint8Array(16)], 'a.skp'));
    expect(busySaid()).toEqual(['busy-title: a.skp 여는 중…']);
    opens[1]!.progress(0.4, '모형 요소 읽는 중');
    opens[1]!.progress(0.5, '모형 요소 읽는 중');
    expect(busySaid()).toEqual([]);
    // ⑤ 여는 동안 다른 파일을 열면(덮개가 떠 있는 채 제목이 바뀜) 바뀐 제목을 한 번 — 앞 열기의 늦은 진행·실패는 버린다
    const third = a.openFile(new File([new Uint8Array(16)], 'b.skp'));
    expect(busySaid()).toEqual(['busy-title: b.skp 여는 중…']);
    opens[1]!.progress(0.6, '모형 요소 읽는 중');
    opens[1]!.reject(new Error('y'));
    await again;
    opens[2]!.progress(0.2, '모형 요소 읽는 중');
    expect(busySaid()).toEqual([]);
    expect([a.els.busy.hidden, a.els.busyTitle.textContent, a.els.busyStage.textContent]).toEqual([false, 'b.skp 여는 중…', '모형 요소 읽는 중 · 20%']);
    opens[2]!.reject(new Error('z'));
    await third;
    expect(a.els.busy.hidden).toBe(true);
  });

  it('붙인 앱 틀의 알림 칸 여덟(알림 상자·덮개·측정 띠 글·잠깐 알림·고른 것 카드 글·새 판 띠·측정값 칸 말풍선·패널 아래 띠)은 서로 안에 들지 않는다 — 측정값 칸 말풍선은 한 마디(role=status·aria-live)', () => {
    const { root, a } = mount();
    const live = [...root.querySelectorAll<HTMLElement>(LIVE_SEL)];
    expect(live).toHaveLength(8);
    for (const el of live) {
      expect(el.parentElement!.closest(LIVE_SEL), el.className).toBeNull();
      expect(el.querySelector(LIVE_SEL), el.className).toBeNull();
    }
    const msg = a.vcb.el.querySelector<HTMLElement>('.vcb-msg')!;
    expect(live).toContain(msg);
    expect([msg.getAttribute('role'), msg.getAttribute('aria-live')]).toEqual(['status', 'polite']);
    expect(a.vcb.el.querySelectorAll(LIVE_SEL)).toHaveLength(1);
    // 칸의 설명(aria-describedby)이 말풍선을 가리킨다 — 설명은 알림 칸이 아니라 같은 글이 두 칸에서 읽히지 않음
    expect(a.vcb.input.getAttribute('aria-describedby')).toBe(msg.id);
  });
});
