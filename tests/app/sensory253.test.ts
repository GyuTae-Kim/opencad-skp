/**
 * 253차: 감각 특성(WCAG 1.3.3 Sensory Characteristics)·의미 있는 순서(WCAG 1.3.2 Meaningful Sequence).
 * (가) 화면 안내 글은 대상을 자리·모양·크기·방향·색·소리만으로 부르지 않는다 — 대상의 보이는 이름(버튼 글·탭·패널 이름)이 함께 있으면 통과.
 *     셈 밖: 3D 보기 방향 이름(보기 이름 자체)·그리기 축 이름·마우스 버튼 이름(장치의 이름)·끄는 방향(조작의 방향)·모형 안 이름(예제 모형의 컴포넌트·재질).
 * (나) 화면에서 보이는 읽는 차례와 DOM 차례가 뜻을 바꿀 만큼 다르지 않다 — styles.css(와 .ts가 넣는 CSS)의 order·-reverse·grid-area·grid-row·
 *     grid-column·position: absolute|fixed 규칙. 셈 밖: 꾸밈(::after 표적 넓힘)·3D 위 덧그림·보이지 않는 칸·알림 영역 관례(나타나면 곧 읽히는 알림 칸).
 * 감사 표(SENSE·ORDER·TS_CSS — 줄 번호는 .runtime/r253/progress.md 표)와 src 소스 글(주석 뺌 — keytrap249 꼴)·사전 원문 열쇠·styles.css 규칙(obscure243 꼴)을 대 보고,
 * 표 밖에 새 원문·새 규칙이 생기면(표의 줄이 없어지면) 실패한다 — 새 것은 판정을 표에 더한다. 253차는 실패가 없어 고친 것이 없다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const SRC = resolve(ROOT, 'src');
/** 주석을 뺀 소스 글(줄 차례는 그대로 — keytrap249·pointercancel248 꼴) */
const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, '')).replace(/(^|\s)\/\/.*$/gm, '$1');
const read = (f: string): string => code(readFileSync(resolve(SRC, f), 'utf8'));
const FILES = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
/** 사전 원문 열쇠(네 사전 열쇠는 같다 — check:i18n) */
const KEYS = Object.keys(JSON.parse(readFileSync(resolve(ROOT, 'site/locales/en.json'), 'utf8')) as Record<string, string>);
/** 파일마다 grep 꼴이 걸린 코드 줄 */
const grep = (re: RegExp): Record<string, string[]> => {
  const out: Record<string, string[]> = {};
  for (const f of FILES) {
    const lines = read(f)
      .split('\n')
      .filter((l) => re.test(l));
    if (lines.length) out[f] = lines;
  }
  return out;
};
const counts = (m: Record<string, unknown[]>): Record<string, number> => Object.fromEntries(Object.entries(m).map(([f, l]) => [f, l.length]));

// ───────────────────────── (가) 안내 원문 ─────────────────────────

/** 지시문 grep 꼴(자리·모양·색 낱말) */
const WORDS = /오른쪽|왼쪽|위쪽|아래쪽|위의|아래의|옆의|빨간|파란|초록|노란|동그란|네모|세모/;
/** 보충 꼴: 자리 낱말 뒤 화면 칸 이름 · 화면 칸 이름 뒤 자리 낱말(「아래 띠에서」·「패널 아래」 꼴) */
const NEAR_A = /(위|아래|옆|오른|왼|가운데|가장자리|끝)[가-힣]* ?(띠|막대|패널|버튼|단추|칸|메뉴|탭|목록|줄|상자|시트)/;
const NEAR_B = /(띠|막대|패널|버튼|칸|메뉴|탭|목록|상자|시트|화면) ?(위|아래|옆|오른쪽|왼쪽|가운데|가장자리|끝|구석)/;

type Out = '3D 방향 이름' | '마우스 버튼' | '모형 안 이름' | '축 이름' | '조작 방향' | '색 값 이름' | '부품의 변' | '부품의 모양';
interface Sense {
  /** 사전 원문 열쇠 */
  key: string;
  /** 가리키는 것 */
  what: string;
  /** 통과면 함께 있는 보이는 이름, 셈 밖이면 갈래 */
  pass?: string;
  out?: Out;
}

/** progress.md (가) 표 1~16 */
const SENSE: Record<number, Sense> = {
  1: { key: '표준 뷰 (1 앞 · 2 뒤 · 3 왼쪽 · 4 오른쪽 · 5 위 · 6 아래 · 7 등각)', what: '표준 뷰 버튼 풀이의 보기 이름', out: '3D 방향 이름' },
  2: { key: '왼쪽 끌기 돌리기 · 오른쪽 끌기 옮기기 · 휠 확대 · F 전체 보기 · 1~7 표준 뷰 · F7 격자', what: '처음 화면 키 줄의 마우스 버튼', out: '마우스 버튼' },
  3: { key: '빨강·초록·파랑 축', what: '정보 탭 그리기 축 줄 머리(SketchUp 축 이름 — 측정 잠금 「빨강 축으로 잠그기」와 같은 이름)', out: '축 이름' },
  4: { key: '왼쪽 끌기: 돌리기 · 오른쪽(가운데) 끌기: 옮기기 · 휠: 확대·축소', what: '정보 탭 조작 줄의 마우스 버튼', out: '마우스 버튼' },
  5: { key: 'F: 전체 보기 · 1~7: 앞·뒤·왼쪽·오른쪽·위·아래·등각 · F7: 격자 · Ctrl/⌘+O: 열기', what: '정보 탭 조작 줄의 보기 이름', out: '3D 방향 이름' },
  6: { key: '파란 천', what: '예제 모형 재질 이름', out: '모형 안 이름' },
  7: { key: '앞 왼쪽 다리', what: '예제 모형 컴포넌트 이름', out: '모형 안 이름' },
  8: { key: '앞 오른쪽 다리', what: '예제 모형 컴포넌트 이름', out: '모형 안 이름' },
  9: { key: '뒤 왼쪽 다리', what: '예제 모형 컴포넌트 이름', out: '모형 안 이름' },
  10: { key: '뒤 오른쪽 다리', what: '예제 모형 컴포넌트 이름', out: '모형 안 이름' },
  11: { key: '앞 · 뒤 · 왼쪽 · 오른쪽 · 위 · 아래 · 남동 등각', what: '바로 가기 안내 1~7 줄의 보기 이름', out: '3D 방향 이름' },
  12: {
    key: '줄자·각도기를 끈 동안 안내를 누르거나 끌기: Ctrl(Mac은 Option)은 더하기, Shift는 넣고 빼기, Shift+Ctrl(Shift+Option)은 빼기 — 끌면 고르기 상자(오른쪽으로 끌면 다 든 것, 왼쪽은 걸친 것까지)',
    what: '고르기 상자를 끄는 방향(고르기 방식)',
    out: '조작 방향',
  },
  13: {
    key: '3D 보기에 초점이 있을 때(줄자·각도기를 끈 동안): 겹친 면·모서리 목록 열기(가상 커서 자리, 커서가 꺼져 있으면 마우스 자리나 3D 보기 가운데 — 초점이 간 줄은 3D에 미리 강조). 마우스는 오른쪽 버튼을 끌지 않고 떼기, 손가락·펜은 길게 누르기',
    what: '마우스 오른쪽 버튼(3D 보기 가운데는 「3D 보기」 이름과 함께)',
    out: '마우스 버튼',
  },
  14: { key: '입력 칸에 글을 넣는 동안에는 바로 가기가 듣지 않습니다. 3D 보기: 왼쪽 끌기 돌리기 · 오른쪽 끌기 옮기기 · 휠 확대.', what: '바로 가기 안내 끝 줄의 마우스 버튼', out: '마우스 버튼' },
  15: { key: '오른쪽', what: '코어 뷰 큐브 면·표준 뷰 메뉴 이름', out: '3D 방향 이름' },
  16: { key: '왼쪽', what: '코어 뷰 큐브 면·표준 뷰 메뉴 이름', out: '3D 방향 이름' },
  // 330차(WCAG 3.1.4 약어 풀이 — 감각 특성으로 부르는 글이 아니라 약어를 푸는 이름): 줄자 결과 dx·dy·dz는 그리기 축(SketchUp 축 이름 — 3번과 같음), RGB는 색 값의 세 성분
  17: { key: 'dx·dy·dz: 빨강·초록·파랑 축 방향 길이', what: '패널 아래 띠 결과 줄 축 성분 약어의 풀이(title — 330차)', out: '축 이름' },
  18: { key: 'RGB: 빨강·초록·파랑 세 값(0~255)', what: '선택 탭 재질 색 칸 값 약어의 풀이(칸 이름 title — 330차)', out: '색 값 이름' },
  // 497차(WCAG 2.5.7 — 끌지 않는 화면 이동): 표준 뷰 메뉴 항목 이름이 곧 그 일(모형이 화면에서 그쪽으로 옮김 — 「모형을 위로」·「아래로」는 지시문 낱말 밖) — 화면 칸 자리를 가리키는 안내가 아님
  19: { key: '모형을 왼쪽으로', what: '표준 뷰 메뉴 화면 옮기기 항목(모형이 움직이는 쪽 — 497차)', out: '조작 방향' },
  20: { key: '모형을 오른쪽으로', what: '표준 뷰 메뉴 화면 옮기기 항목(모형이 움직이는 쪽 — 497차)', out: '조작 방향' },
  // 564차 옆면 구멍: 부품(DXF 도면)의 어느 변인지 — 화면 칸을 가리키지 않는다. 어느 쪽에서 본 것인지는 26번이 풀이한다
  21: { key: '왼쪽 변', what: '판 부품 옆면 구멍이 난 변', out: '부품의 변' },
  22: { key: '오른쪽 변', what: '판 부품 옆면 구멍이 난 변', out: '부품의 변' },
  23: { key: '위쪽 변', what: '판 부품 옆면 구멍이 난 변', out: '부품의 변' },
  24: { key: '아래쪽 변', what: '판 부품 옆면 구멍이 난 변', out: '부품의 변' },
  25: { key: '{0} 구멍 {1}개: 지름 {2}, 깊이 {3}, 앞면에서 {4}, 왼쪽 끝에서 {5} {6}', what: '구멍 자리를 재는 변의 끝', out: '부품의 변' },
  26: {
    key: '옆면 구멍의 변과 끝은 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽입니다. DXF에는 위에서 본 네모로 도면층 SIDE에 두고, 도면층 이름 끝에 앞면에서 구멍 가운데까지의 거리를 붙입니다.',
    what: '변의 이름을 정한 놓임과 DXF에 그린 꼴(도면층 이름과 함께)',
    out: '부품의 변',
  },
  // 565차 재단 배치: CSV 칸 이름(원판의 왼쪽 끝에서 잰 거리)과 앉히는 법의 풀이 — 화면 칸을 가리키지 않는다
  27: { key: '왼쪽에서', what: '배치 CSV의 자리 칸(원판 왼쪽 끝에서)', out: '부품의 변' },
  28: { key: '톱으로 한쪽 끝에서 다른 쪽 끝까지 곧게 자르는 배치입니다. 부품을 감싸는 네모로 앉히고, 두께와 재질이 같은 부품끼리 한 원판에 놓습니다.', what: '부품을 앉히는 꼴(감싸는 네모)', out: '부품의 변' },
  // 566차 옆면 홈: 564차 구멍과 같은 꼴(변의 끝부터 잰 길이·자리와 그 놓임의 풀이)
  29: { key: '왼쪽 끝부터 길이 {0}', what: '끝이 트인 홈이 시작하는 변의 끝', out: '부품의 변' },
  30: { key: '오른쪽 끝부터 길이 {0}', what: '끝이 트인 홈이 시작하는 변의 끝', out: '부품의 변' },
  31: { key: '{0} 홈 {1}개: 길이 {2}, 폭 {3}, 깊이 {4}, 앞면에서 홈까지 {5}, 왼쪽 끝에서 홈까지 {6} {7}', what: '홈 자리를 재는 변의 끝', out: '부품의 변' },
  32: {
    key: '옆면 홈과 네모난 구멍도 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽으로 적습니다. DXF에는 위에서 본 네모로 도면층 SLOT에 두고, 도면층 이름 끝에 앞면에서 홈의 가까운 벽까지의 거리와 폭(W)을 붙입니다.',
    what: '변의 이름을 정한 놓임과 DXF에 그린 꼴(도면층 이름과 함께)',
    out: '부품의 변',
  },
  // 566차 묶음마다 다른 원판: 위의 칸을 보이는 이름으로도 부른다(569차 톱날 폭과 여유도)
  33: {
    key: '두께와 재질이 다른 묶음에 다른 원판이나 톱날을 쓸 때 고칩니다. 비워 둔 칸은 위의 「원판 길이」·「원판 폭」·「톱날 폭」·「가장자리 여유」 값을 따릅니다.',
    what: '비워 두면 따를 칸(위의 원판 길이·폭·톱날 폭·여유)',
    pass: '「원판 길이」·「원판 폭」·「톱날 폭」·「가장자리 여유」',
  },
  // 567차 끝이 둥근 옆면 홈: 566차 홈과 같은 꼴
  34: { key: '{0} 끝이 둥근 홈 {1}개: 길이 {2}, 폭 {3}, 깊이 {4}, 앞면에서 홈까지 {5}, 왼쪽 끝에서 홈까지 {6} {7}', what: '홈 자리를 재는 변의 끝', out: '부품의 변' },
  35: {
    key: '끝이 둥근 홈(도미노 등)도 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽으로 적고, 길이는 둥근 끝에서 끝까지입니다. DXF에는 위에서 본 네모로 도면층 OBLONG에 두고, 도면층 이름 끝에 앞면에서 홈의 가까운 벽까지의 거리와 폭(W)을 붙입니다.',
    what: '변의 이름을 정한 놓임과 DXF에 그린 꼴(도면층 이름과 함께)',
    out: '부품의 변',
  },
  // 569차 한쪽 끝만 둥근 옆면 홈: 567차 안내와 같은 꼴(세부의 글은 자리 낱말이 틀에 없다)
  36: {
    key: '한쪽 끝만 둥근 홈(판의 끝에서 들어와 멈춘 것)도 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽으로 적고, 길이는 판의 끝에서 둥근 끝까지입니다. DXF에는 위에서 본 네모로 도면층 HALFROUND에 두고, 도면층 이름 끝에 앞면에서 홈의 가까운 벽까지의 거리와 폭(W)을 붙입니다.',
    what: '변의 이름을 정한 놓임과 DXF에 그린 꼴(도면층 이름과 함께)',
    out: '부품의 변',
  },
  // 570차 바닥이 둥근 홈과 두 끝이 막힌 채 한쪽만 둥근 홈: 566차 홈과 같은 꼴에 둥근 쪽의 끝 이름
  37: { key: '{0} 바닥이 둥근 홈 {1}개: 길이 {2}, 폭 {3}, 깊이 {4}, 앞면에서 홈까지 {5}, 왼쪽 끝에서 홈까지 {6} {7}', what: '홈 자리를 재는 변의 끝', out: '부품의 변' },
  38: { key: '{0} 한쪽 끝만 둥근 홈 {1}개: 길이 {2}, 폭 {3}, 깊이 {4}, 앞면에서 홈까지 {5}, 왼쪽 끝에서 홈까지 {6} {7}, 둥근 쪽은 {8}', what: '홈 자리를 재는 변의 끝', out: '부품의 변' },
  39: { key: '아래쪽 끝', what: '홈의 둥근 쪽', out: '부품의 변' },
  40: { key: '위쪽 끝', what: '홈의 둥근 쪽', out: '부품의 변' },
  41: { key: '왼쪽 끝', what: '홈의 둥근 쪽', out: '부품의 변' },
  42: { key: '오른쪽 끝', what: '홈의 둥근 쪽', out: '부품의 변' },
  43: {
    key: '두 끝이 막히고 한쪽만 둥근 홈의 길이는 곧은 끝에서 둥근 끝까지입니다. DXF에는 위에서 본 네모로 도면층 HALFROUND에 둡니다.',
    what: 'DXF에 그린 꼴(도면층 이름과 함께)',
    out: '부품의 변',
  },
  44: {
    key: '바닥이 둥근 홈은 바닥이 반원이고, 깊이는 가장 깊은 데까지입니다. DXF에는 위에서 본 네모로 도면층 ROUNDBOTTOM에 둡니다.',
    what: 'DXF에 그린 꼴(도면층 이름과 함께)',
    out: '부품의 변',
  },
  // 570차 자르고 남는 토막: 배치도의 빈 네모 — 같은 크기를 장마다 「자르고 남는 토막: …」 글로도 적는다
  45: {
    key: '자르고 남는 토막은 배치도에서 칠하지 않은 네모에 크기를 기울여 적고, 배치 DXF에서는 도면층 LEFTOVER에 둡니다. 배치 CSV에서는 끝에 번호와 개수를 비워 적습니다.',
    what: '배치도에서 토막을 그린 꼴(그림 아래에 같은 이름의 글 줄이 있다)',
    pass: '자르고 남는 토막',
  },
  // 572차 두 판의 부품 견주기: 구멍과 홈의 모양 이름, 자리를 재는 부품의 끝(DXF에서 본 놓임)
  46: { key: '{0} × {1}, 깊이 {2} {3} 네모나지 않은 홈', what: '견준 부품의 홈 모양', out: '부품의 모양' },
  47: { key: '{0} × {1} {2} 네모나지 않은 관통 구멍', what: '견준 부품의 구멍 모양', out: '부품의 모양' },
  48: { key: '{0} × {1}, 깊이 {2} {3} 네모난 홈', what: '견준 부품의 홈 모양', out: '부품의 모양' },
  49: { key: '{0} × {1} {2} 네모난 관통 구멍', what: '견준 부품의 구멍 모양', out: '부품의 모양' },
  50: { key: '없어진 구멍·홈 {0}개: {1}, 왼쪽 끝과 아래 끝에서 {2} {3}', what: '구멍 자리를 재는 부품의 끝', out: '부품의 변' },
  51: { key: '더해진 구멍·홈 {0}개: {1}, 왼쪽 끝과 아래 끝에서 {2} {3}', what: '구멍 자리를 재는 부품의 끝', out: '부품의 변' },
  52: { key: '달라진 구멍·홈 {0}개: {1} → {2}, 왼쪽 끝과 아래 끝에서 {3} {4}', what: '구멍 자리를 재는 부품의 끝', out: '부품의 변' },
  53: { key: '구멍과 홈의 자리는 지금 목록의 DXF에서 본 왼쪽 끝과 아래 끝에서 가운데까지의 거리입니다.', what: '구멍 자리를 재는 부품의 끝과 그 놓임', out: '부품의 변' },
  // 573차 V홈·주먹장 홈·T홈
  54: {
    key: 'V홈·주먹장 홈·T홈의 폭은 입구의 폭입니다. 넓은 면의 것은 입구의 네모를 DXF 도면층 VEE·DOVETAIL·TSLOT에, 옆면의 것은 위에서 본 네모를 SLOTVEE·SLOTDOVETAIL·SLOTT에 둡니다.',
    what: 'DXF에 그린 꼴(도면층 이름과 함께)',
    out: '부품의 변',
  },
  // 574차 옆면 재질의 변
  55: { key: '위쪽·아래쪽 변이 긴 쪽, 왼쪽·오른쪽 변이 짧은 쪽입니다(앞면이 보이게 놓은 DXF의 모양). 크기와 윤곽은 모형 그대로이고 테이프의 두께를 빼지 않았습니다.', what: '변의 이름을 정한 놓임', out: '부품의 변' },
  // 575차: 테이프의 두께를 넣었을 때의 같은 안내
  56: { key: '위쪽·아래쪽 변이 긴 쪽, 왼쪽·오른쪽 변이 짧은 쪽입니다(앞면이 보이게 놓은 DXF의 모양). 마감 크기는 모형 그대로이고, 재단 크기는 테이프를 붙인 변에서 그 두께를 뺀 것입니다.', what: '변의 이름을 정한 놓임', out: '부품의 변' },
  // 577차: 재단한 판의 끝에서 잰 자리
  57: { key: '왼쪽 끝에서 {0}', what: '재단한 판에서 구멍 자리를 재는 변의 끝', out: '부품의 변' },
  58: { key: '왼쪽 끝에서 홈까지 {0}', what: '재단한 판에서 홈 자리를 재는 변의 끝', out: '부품의 변' },
  // 579차 각재: 면 이름과 자리를 재는 면·끝, 단면과 홈의 모양
  59: { key: '덩어리나 네모나지 않은 막대', what: '판도 각재도 아닌 것의 모양', out: '부품의 모양' },
  60: { key: '판이 아닌 것 가운데 단면이 네모이고 곧은 막대는 각재로 보아 판 뒤에 길이 × 단면으로 적습니다. 단면의 긴 변이 300 mm까지이고 길이가 그 1.5배 이상인 것만입니다. 폭이 두께의 1.5배 이상이거나 같은 두께의 판이 있는 것은 판으로 봅니다.', what: '각재로 보는 단면의 모양', out: '부품의 모양' },
  61: { key: '각재의 여섯 면은 긴 쪽을 가로로, 앞쪽 면이 보이게 놓은 모양(DXF)에서 본 쪽입니다. 줄을 누르면 3D 보기의 첫째 각재에 앞쪽 면, 위쪽 면, 왼쪽 끝면이 어디인지 적습니다.', what: '각재의 면 이름을 정한 놓임', out: '부품의 변' },
  62: { key: '각재의 가공은 부재의 가장 바깥에서 잰 자리입니다. 구멍은 가운데까지, 홈은 가까운 벽까지이고, 길이 쪽은 왼쪽 끝에서 잽니다.', what: '가공 자리를 재는 각재의 끝', out: '부품의 변' },
  63: { key: '왼쪽 끝면', what: '각재의 면 이름', out: '부품의 변' },
  64: { key: '오른쪽 끝면', what: '각재의 면 이름', out: '부품의 변' },
  65: { key: '위쪽 면', what: '각재의 면 이름', out: '부품의 변' },
  66: { key: '아래쪽 면', what: '각재의 면 이름', out: '부품의 변' },
  67: { key: '왼쪽 끝부터 길이 {0}, 폭 {1}, 깊이 {2}', what: '끝이 트인 홈이 시작하는 각재의 끝', out: '부품의 변' },
  68: { key: '오른쪽 끝부터 길이 {0}, 폭 {1}, 깊이 {2}', what: '끝이 트인 홈이 시작하는 각재의 끝', out: '부품의 변' },
  69: { key: '{0}, 앞쪽 면에서 장부까지 {1}, 아래쪽 면에서 장부까지 {2}', what: '장부 자리를 재는 각재의 면', out: '부품의 변' },
  70: { key: '{0}, 앞쪽 면에서 {1}, 아래쪽 면에서 {2}', what: '구멍 자리를 재는 각재의 면', out: '부품의 변' },
  71: { key: '{0}, 왼쪽 끝에서 {1}, 아래쪽 면에서 {2}', what: '구멍 자리를 재는 각재의 끝과 면', out: '부품의 변' },
  72: { key: '{0}, 왼쪽 끝에서 {1}, 앞쪽 면에서 {2}', what: '구멍 자리를 재는 각재의 끝과 면', out: '부품의 변' },
  73: { key: '{0}, 아래쪽 면에서 홈까지 {1}', what: '홈 자리를 재는 각재의 면', out: '부품의 변' },
  74: { key: '{0}, 왼쪽 끝에서 홈까지 {1}', what: '홈 자리를 재는 각재의 끝', out: '부품의 변' },
  75: { key: '{0}, 앞쪽 면에서 홈까지 {1}, 아래쪽 면에서 홈까지 {2}', what: '홈 자리를 재는 각재의 면', out: '부품의 변' },
  76: { key: '{0}, 왼쪽 끝에서 홈까지 {1}, 아래쪽 면에서 홈까지 {2}', what: '홈 자리를 재는 각재의 끝과 면', out: '부품의 변' },
  77: { key: '{0}, 왼쪽 끝에서 홈까지 {1}, 앞쪽 면에서 홈까지 {2}', what: '홈 자리를 재는 각재의 끝과 면', out: '부품의 변' },
  78: { key: '네모가 아닌 데가 윤곽에 더 있음(DXF에서 확인)', what: '각재의 윤곽에 남은 모양(DXF 파일에서 본다)', out: '부품의 모양' },
  79: { key: '{0} 네모나지 않은 홈 {1}개: {2} {3}', what: '각재의 홈 모양', out: '부품의 모양' },
  80: { key: '네모나지 않은 홈 {0}개 → {1}개: {2} {3}', what: '견준 각재의 홈 모양', out: '부품의 모양' },
  // 580차: 크기가 바뀐 부품의 구멍·홈의 거리를 재는 끝
  81: { key: '왼쪽 끝에서의 거리', what: '거리를 재는 부품의 끝', out: '부품의 변' },
  82: { key: '오른쪽 끝에서의 거리', what: '거리를 재는 부품의 끝', out: '부품의 변' },
  83: { key: '아래쪽 면에서의 거리', what: '거리를 재는 각재의 면', out: '부품의 변' },
  84: { key: '위쪽 면에서의 거리', what: '거리를 재는 각재의 면', out: '부품의 변' },
  85: { key: '왼쪽 끝에서 잰 것', what: '거리를 지킨 부품의 끝', out: '부품의 변' },
  86: { key: '오른쪽 끝에서 잰 것', what: '거리를 지킨 부품의 끝', out: '부품의 변' },
  87: { key: '아래쪽 면에서 잰 것', what: '거리를 지킨 각재의 면', out: '부품의 변' },
  88: { key: '위쪽 면에서 잰 것', what: '거리를 지킨 각재의 면', out: '부품의 변' },
  // 581차: 비스듬히 자른 각재를 놓은 차례와 자리
  89: { key: '배치도의 비스듬한 끝은 알아보기 쉽게 실제보다 더 기울여 그립니다. 앞쪽이 짧은 끝은 실선, 뒤쪽이 짧은 끝은 점선입니다. 위쪽, 아래쪽, 앞쪽, 뒤쪽은 배치도에서 본 쪽이고, 부품 목록의 면 이름이 아닙니다.', what: '배치도에 그린 꼴과 쪽 이름의 풀이(끝마다의 각과 짧은 쪽은 「자르는 차례와 자리」의 글에도 있다)', out: '부품의 변' },
  90: { key: '왼쪽 끝: {0}', what: '원재에 놓은 각재의 끝', out: '부품의 변' },
  91: { key: '오른쪽 끝: {0}', what: '원재에 놓은 각재의 끝', out: '부품의 변' },
  92: { key: '위쪽', what: '비스듬한 끝의 짧은 쪽', out: '부품의 변' },
  93: { key: '아래쪽', what: '비스듬한 끝의 짧은 쪽', out: '부품의 변' },
  94: { key: '왼쪽 끝의 자리', what: '자르기 CSV의 자리 칸(원재 왼쪽 끝에서)', out: '부품의 변' },
  95: { key: '오른쪽 끝의 자리', what: '자르기 CSV의 자리 칸(원재 왼쪽 끝에서)', out: '부품의 변' },
  96: { key: '왼쪽 끝 자르기', what: '자르기 CSV의 끝 칸', out: '부품의 변' },
  97: { key: '오른쪽 끝 자르기', what: '자르기 CSV의 끝 칸', out: '부품의 변' },
  // 582차 묶음마다 다른 원재 길이: 33과 같은 꼴
  98: { key: '단면이나 재질에 따라 살 수 있는 길이가 다르면 여기에 적습니다. 비워 둔 칸은 위의 「원재 길이」를 따릅니다.', what: '비워 두면 따를 칸(위의 원재 길이)', pass: '「원재 길이」' },
  // 586차 가공 합계: 판 것의 꼴 이름
  99: { key: '각재의 네모 자리', what: '합계의 갈래(판 것의 꼴)', out: '부품의 모양' },
  100: { key: '넓은 면의 네모 자리', what: '합계의 갈래(판 것의 꼴)', out: '부품의 모양' },
  101: { key: '옆면의 네모 자리', what: '합계의 갈래(판 것의 꼴)', out: '부품의 모양' },
  102: { key: '네모나지 않은 자리(두른 네모의 크기)', what: '합계의 갈래(판 것의 꼴)', out: '부품의 모양' },
  103: { key: '네모나지 않은 자리: 개수만 세고 길이는 더하지 않음', what: '길이를 더하지 않은 까닭(판 것의 꼴)', out: '부품의 모양' },
  104: { key: '윤곽에 네모가 아닌 데가 더 있는 각재', what: '합계에 들지 않은 까닭(부품의 꼴)', out: '부품의 모양' },
  105: { key: '길이가 폭의 3배 이상이거나 두 끝이 모두 트였거나 끝이 둥근 것은 홈으로 보고 길이를 더합니다. 그 밖의 네모난 것은 네모 자리로 크기마다 셉니다.', what: '홈과 네모 자리를 가르는 꼴', out: '부품의 모양' },
  106: { key: '같은 깊이로 서로 이어진 네모난 홈은 저마다 하나로 세고 입구의 중심선에서 길이를 잽니다. 다른 홈에서 멈춘 끝은 두 중심선이 만나는 점까지입니다.', what: '홈의 꼴', out: '부품의 모양' },
  // 588차 부품의 줄의 넓은 면 가공과 가공 도면
  107: { key: '넓은 면 네모나지 않은 관통 구멍 {0}개: 두른 네모의 길이 {1}, 폭 {2} {3}', what: '넓은 면에 뚫린 것의 꼴', out: '부품의 모양' },
  108: { key: '넓은 면 네모나지 않은 홈 {0}개: 두른 네모의 길이 {1}, 폭 {2}, 깊이 {3} {4}', what: '넓은 면에 판 것의 꼴', out: '부품의 모양' },
  109: { key: '{0}(두른 네모)', what: '네모가 아닌 것의 자리를 잰 꼴', out: '부품의 모양' },
  110: { key: '윤곽의 꼭짓점: 왼쪽 아래에서 시작해 반시계로', what: '꼭짓점을 적는 차례(번호를 도면에도 적는다)', out: '부품의 변' },
  111: { key: 'X는 도면의 왼쪽 끝에서, Y는 아래 끝에서 잰 거리입니다. 둥근 것은 가운데, 네모와 홈은 두 끝의 자리입니다.', what: '자리를 재는 부품의 끝(X와 Y를 도면에도 적는다)', out: '부품의 변' },
  112: { key: '네모나지 않은 것은 두른 네모의 자리입니다. 모양은 DXF로 옮기세요.', what: '네모가 아닌 것의 자리를 잰 꼴', out: '부품의 모양' },
  // 590차 치수 도면: 가구를 보는 쪽(3D 보기의 표준 뷰 이름)과 종이에 놓은 그림 — 그림마다 이름을 함께 적는다
  113: { key: '3D 보기의 오른쪽', what: '앞으로 볼 쪽', out: '3D 방향 이름' },
  114: { key: '3D 보기의 왼쪽', what: '앞으로 볼 쪽', out: '3D 방향 이름' },
  115: { key: '가구가 다 됐을 때의 모양을 앞, 위, 오른쪽에서 보고 전체 크기와 칸의 안쪽 치수를 넣습니다. 인쇄 창에서 PDF로 저장할 수도 있습니다.', what: '가구를 보는 쪽', out: '3D 방향 이름' },
  // 604차 만들기 전 점검: 가구를 앞에서 본 쪽이고, 부품의 번호를 함께 적는다
  150: { key: '왼쪽 경첩으로 여는 문', what: '문의 경첩이 있는 쪽', out: '3D 방향 이름' },
  151: { key: '오른쪽 경첩으로 여는 문', what: '문의 경첩이 있는 쪽', out: '3D 방향 이름' },
  152: { key: '위쪽 경첩으로 여는 문', what: '문의 경첩이 있는 쪽', out: '3D 방향 이름' },
  153: { key: '아래쪽 경첩으로 여는 문', what: '문의 경첩이 있는 쪽', out: '3D 방향 이름' },
  154: { key: '왼쪽 경첩', what: '〃', out: '3D 방향 이름' },
  155: { key: '오른쪽 경첩', what: '〃', out: '3D 방향 이름' },
  156: { key: '위쪽 경첩', what: '〃', out: '3D 방향 이름' },
  157: { key: '아래쪽 경첩', what: '〃', out: '3D 방향 이름' },
  158: { key: '왼쪽 경첩을 찾음', what: '〃', out: '3D 방향 이름' },
  159: { key: '오른쪽 경첩을 찾음', what: '〃', out: '3D 방향 이름' },
  160: { key: '위쪽 경첩을 찾음', what: '〃', out: '3D 방향 이름' },
  161: { key: '아래쪽 경첩을 찾음', what: '〃', out: '3D 방향 이름' },
  162: { key: '왼쪽 끝에서 {0}, 아래쪽 끝에서 {1} {2}', what: '자리를 재는 부품의 끝', out: '부품의 변' },
  // 603차 조립 설명서
  145: { key: '왼쪽 앞에서 본 모양', what: '그림이 보는 쪽', out: '3D 방향 이름' },
  146: { key: '오른쪽 뒤에서 본 모양', what: '그림이 보는 쪽', out: '3D 방향 이름' },
  147: { key: '왼쪽 뒤에서 본 모양', what: '그림이 보는 쪽', out: '3D 방향 이름' },
  148: { key: '오른쪽에서 붙임', what: '부품이 오는 쪽(그림에도 이음선으로 보이고, 붙는 부품의 번호를 함께 적는다)', out: '3D 방향 이름' },
  149: { key: '왼쪽에서 붙임', what: '부품이 오는 쪽(〃)', out: '3D 방향 이름' },
  116: { key: '오른쪽에서 본 모양', what: '그림의 이름(보는 쪽)', out: '3D 방향 이름' },
  117: { key: '위쪽은 위에서, 오른쪽은 오른쪽에서 본 모양입니다. 도면에서 재지 말고 적힌 값을 쓰세요.', what: '그림마다 보는 쪽(그림에도 이름을 적는다)', out: '3D 방향 이름' },
  // 591차 각재의 여섯 면 도면: 면의 이름과, 도면마다 어디에서 잰 자리인지(기준 모퉁이를 점과 X · Y 화살로 도면에도 그린다)
  118: { key: '위쪽 면에서 본 모양', what: '각재의 면', out: '부품의 변' },
  119: { key: '아래쪽 면에서 본 모양', what: '각재의 면', out: '부품의 변' },
  120: { key: '왼쪽 끝면에서 본 모양', what: '각재의 면', out: '부품의 변' },
  121: { key: '오른쪽 끝면에서 본 모양', what: '각재의 면', out: '부품의 변' },
  122: { key: 'X는 왼쪽 끝에서, Y는 아래쪽 면에서 잰 거리입니다.', what: '자리를 재는 각재의 끝과 면', out: '부품의 변' },
  123: { key: 'X는 왼쪽 끝에서, Y는 앞쪽 면에서 잰 거리입니다. 앞쪽 면은 도면의 아래에 있습니다.', what: '〃', out: '부품의 변' },
  124: { key: 'X는 왼쪽 끝에서, Y는 아래쪽 면에서 잰 거리입니다. 아래쪽 면은 도면의 위에 있습니다.', what: '〃', out: '부품의 변' },
  125: { key: 'X는 왼쪽 끝에서, Y는 앞쪽 면에서 잰 거리입니다. 앞쪽 면은 도면의 위에 있습니다.', what: '〃', out: '부품의 변' },
  126: { key: 'X는 앞쪽 면에서, Y는 아래쪽 면에서 잰 거리입니다. 앞쪽 면은 도면의 오른쪽에 있습니다.', what: '〃', out: '부품의 변' },
  127: { key: 'X는 앞쪽 면에서, Y는 아래쪽 면에서 잰 거리입니다. 앞쪽 면은 도면의 왼쪽에 있습니다.', what: '〃', out: '부품의 변' },
  128: { key: '둥근 것은 가운데, 네모와 홈과 장부는 두 끝의 자리입니다.', what: '자리를 재는 데', out: '부품의 모양' },
  129: { key: '네 면의 도면은 왼쪽 끝을 왼쪽에 둔 채 굴려 본 것이고, 두 끝면은 밖에서 본 것입니다.', what: '각재를 놓고 본 쪽', out: '부품의 변' },
  // 591차 치수 도면: 적지 못한 안쪽 치수가 앞에서 본 그림의 어디인지
  130: { key: '안쪽 높이 {0} {1}: 맨 아래에서 {2}부터 {3}까지, 왼쪽 끝에서 {4}부터 {5}까지', what: '자리를 재는 가구의 끝', out: '부품의 변' },
  131: { key: '안쪽 폭 {0} {1}: 왼쪽 끝에서 {2}부터 {3}까지, 맨 아래에서 {4}부터 {5}까지', what: '〃', out: '부품의 변' },
  // 592차 가구 나누기: 「맨 위」는 묶음의 단계다
  132: { key: '맨 위의 그룹이나 구성 요소 하나를 가구 하나로 봅니다. 온 모형을 감싼 것 하나뿐이면 그 안을 봅니다. 치수 도면, 조립 그림, 작업 묶음을 이 가구마다 낼 수 있습니다.', what: '구성 나무의 가장 바깥 단계', out: '모형 안 이름' },
  // 593차 원판 배치의 가구 번호: 그림에 자리가 없으면 그 배치도의 글에 부품 번호와 함께 적는다
  // 595차 남은 부품을 재료로
  134: { key: '설계가 바뀌어 남은 부품을 고르면 그것부터 켜서 씁니다. 이미 붙였거나 버린 것은 고르지 마세요. 구멍과 홈, 비스듬한 변이 걸리지 않는 가장 넓은 네모에만 앉히고, 가장자리 여유는 빼지 않습니다.', what: '앉힐 자리의 꼴', out: '부품의 모양' },
  135: { key: '쓸 수 있는 자리: 왼쪽 끝에서 {0}, 아래 끝에서 {1}부터 {2} × {3} {4}', what: '자리를 재는 부품의 끝', out: '부품의 변' },
  // 596차 철물 목록
  136: { key: '뒤집어 놓은 것은 거울에 비친 모양입니다. 왼쪽과 오른쪽이 다른 경첩이나 레일은 나눠 사고, 좌우가 같은 것은 모두 같은 물건입니다.', what: '왼쪽용과 오른쪽용으로 나뉜 철물', out: '부품의 모양' },
  // 598차 남은 각재와 재료비의 가공
  137: { key: '남은 부품은 그 이름표의 앞쪽 면이 보이게 놓은 것이고, 자리는 그 부품의 왼쪽 끝에서 잰 것입니다. 빗금 친 데는 구멍이나 홈, 비스듬한 끝이 있어 쓰지 않습니다.', what: '자리를 재는 부품의 끝과 놓은 쪽', out: '부품의 변' },
  138: { key: '네모 자리 파기', what: '파낸 자리의 꼴', out: '부품의 모양' },
  139: { key: '왼쪽 끝에서 {0}~{1} {2}만 씀', what: '자리를 재는 부품의 끝', out: '부품의 변' },
  140: { key: '위쪽 변 엣지', what: '엣지를 붙일 변(599차 재단 의뢰표의 칸)', out: '부품의 변' },
  141: { key: '아래쪽 변 엣지', what: '〃', out: '부품의 변' },
  142: { key: '왼쪽 변 엣지', what: '〃', out: '부품의 변' },
  143: { key: '오른쪽 변 엣지', what: '〃', out: '부품의 변' },
  144: { key: '홈과 네모 자리 수', what: '파낸 자리의 꼴', out: '부품의 모양' },
  163: { key: '긴 변(위쪽과 아래쪽)은 길이 방향의 변이고 짧은 변(왼쪽과 오른쪽)은 폭 방향의 변임', what: '엣지를 붙일 변(606차 재단 의뢰표의 비고 — 어느 변인지를 길이로도 밝힌다)', out: '부품의 변' },
  164: { key: '긴 변(위쪽과 아래쪽)은 길이가 {0} {1}인 변이고 짧은 변(왼쪽과 오른쪽)은 {2} {3}인 변임', what: '〃', out: '부품의 변' },
  // 607차 미닫이와 접는 문: 문을 단 변과 미는 쪽
  165: { key: '왼쪽에 단 접는 문', what: '접는 문을 단 변(607차)', out: '부품의 변' },
  166: { key: '오른쪽에 단 접는 문', what: '〃', out: '부품의 변' },
  167: { key: '위쪽에 단 접는 문', what: '〃', out: '부품의 변' },
  168: { key: '아래쪽에 단 접는 문', what: '〃', out: '부품의 변' },
  169: { key: '위쪽 레일과의 틈', what: '문짝의 위 변과 레일의 사이', out: '부품의 변' },
  170: { key: '아래쪽 레일과의 틈', what: '문짝의 아래 변과 레일의 사이', out: '부품의 변' },
  171: { key: '왼쪽으로 미는 문', what: '미는 쪽', out: '부품의 변' },
  172: { key: '오른쪽으로 미는 문', what: '〃', out: '부품의 변' },
  173: { key: '왼쪽 문짝에 이어 접음', what: '이어 접을 문짝이 있는 쪽', out: '부품의 변' },
  174: { key: '오른쪽 문짝에 이어 접음', what: '〃', out: '부품의 변' },
  175: { key: '위쪽 문짝에 이어 접음', what: '〃', out: '부품의 변' },
  176: { key: '아래쪽 문짝에 이어 접음', what: '〃', out: '부품의 변' },
  177: { key: '옆이나 위아래의 문짝에 이어 접는 문으로 봄', what: '〃', out: '부품의 변' },
  // 608차 설치도: 벽을 앞에 두고 본 쪽이고, 벽의 글자와 가구 번호를 함께 적는다(그림에도 있다)
  178: { key: '왼쪽 벽까지 {0}', what: '벽에서 떨어져 놓이는 것에서 벽까지', out: '3D 방향 이름' },
  179: { key: '오른쪽 벽까지 {0}', what: '〃', out: '3D 방향 이름' },
  180: { key: '앞쪽에서는 왼쪽 벽까지 {0}', what: '비스듬한 옆 벽까지의 좁은 쪽', out: '3D 방향 이름' },
  181: { key: '앞쪽에서는 오른쪽 벽까지 {0}', what: '〃', out: '3D 방향 이름' },
  182: { key: '왼쪽 귀에서 {0}', what: '벽의 귀에서 잰 거리', out: '3D 방향 이름' },
  183: { key: '벽의 왼쪽 끝에서 {0}', what: '벽의 끝에서 잰 거리', out: '3D 방향 이름' },
  // 609차 설치도의 CSV의 칸 이름과 DXF의 안내: 위쪽 가구는 평면의 파선이고 도면층 이름을 함께 적는다
  184: { key: '왼쪽 귀에서', what: 'CSV의 칸 — 벽의 귀에서 잰 거리', out: '3D 방향 이름' },
  185: { key: '벽의 왼쪽 끝에서', what: 'CSV의 칸 — 벽의 끝에서 잰 거리', out: '3D 방향 이름' },
  186: { key: 'DXF는 실제 크기이고 평면과 입면을 위에서부터 늘어놓습니다. 벽과 가구의 선은 도면층 VISIBLE, 평면에서 파선으로 그린 위쪽 가구는 HIDDEN, 치수선은 DIM, 글과 번호는 TEXT에 둡니다. 치수는 선과 글이라 CAD에서 도형을 고쳐도 따라 바뀌지 않습니다.', what: '위에 거는 가구', out: '3D 방향 이름' },
  // 610차 발주 목록: 거울로 놓은 철물은 왼쪽 것과 오른쪽 것이 따로 있다. 살 것의 이름과 크기, 개수를 함께 적는다
  187: { key: '뒤집어 놓은 것 {0}개: 왼쪽과 오른쪽이 다른 철물이면 나눠 주문하세요.', what: '왼쪽용과 오른쪽용이 따로인 철물', out: '부품의 모양' },
  // 611차 무늬를 이은 묶음: 앞에서 본 차례이고, 부품마다 「무늬 A 1/2」로 몇째인지 함께 적는다
  188: { key: '무늬를 이은 부품은 번호가 같아도 서로 바꾸지 마세요. 차례는 앞에서 보아 왼쪽부터, 위부터입니다.', what: '앞에서 본 문짝의 차례', out: '3D 방향 이름' },
  189: { key: '두 쪽으로 놓인 묶음의 차례는 앞에서 보아 왼쪽부터, 위부터입니다. 바꾸려면 「늘어놓는 법」에서 한 줄을 고르세요.', what: '〃', out: '3D 방향 이름' },
  190: { key: '번호 곁의 작은 글은 그 부품이 든 가구의 번호입니다. 자리가 없어 적지 못한 것은 배치도 아래의 글에 있습니다. 무늬를 이은 것이 아니면 같은 번호의 부품은 서로 바꿔도 같습니다.', what: '배치도에 적지 못한 가구 번호를 적은 데', pass: '배치도' },
  133: { key: '번호 곁의 작은 글은 그 부품이 든 가구의 번호입니다. 자리가 없어 적지 못한 것은 배치도 아래의 글에 있습니다. 같은 번호의 부품은 서로 바꿔도 같습니다.', what: '배치도에 적지 못한 가구 번호를 적은 데', pass: '배치도' },
};
/** src 코드 줄 → 표 줄(파일 안 차례 — sample.ts 끝 둘은 「파란 천」을 다시 부르는 줄). 15·16은 코어 글이라 src에 따로 선 글이 없다 */
const SENSE_AT: Record<string, number[]> = {
  'app/app.ts': [1, 2],
  'app/barview.ts': [139, 92, 94, 98, 137, 89, 90, 91],
  // 610차: 가공의 갈래 이름을 costview에서 옮김
  'app/costs.ts': [138],
  'app/stockview.ts': [187],
  'app/shopview.ts': [188],
  'app/matchview.ts': [189],
  'app/order.ts': [140, 141, 142, 143, 144, 163, 164],
  'app/drawview.ts': [122, 123, 124, 125, 126, 127, 109, 110, 128, 111, 112, 129],
  'app/edgeview.ts': [56, 55],
  'app/endsview.ts': [81, 83, 85, 87],
  'app/infotab.ts': [3, 4, 5, 18],
  'app/installview.ts': [178, 179, 180, 182, 186, 184],
  'app/measure.ts': [17],
  'app/nestview.ts': [133, 190, 27, 188, 28, 33, 45, 135],
  'app/spares.ts': [134],
  'app/goodsview.ts': [136],
  'app/platesview.ts': [59, 60, 26],
  'app/platetext.ts': [21, 107, 108, 25, 57, 29, 37, 41, 38, 34, 31, 58, 63, 67, 68, 69, 70, 71, 72, 73, 73, 74, 75, 76, 77, 78, 39, 79, 80],
  'app/sample.ts': [6, 7, 8, 9, 10, 6, 6],
  'app/scenecam.ts': [19, 20],
  'app/shortcuts.ts': [11, 12, 13, 14],
  'app/furnview.ts': [132],
  'app/sizeview.ts': [113, 114, 130, 131, 117, 116, 115],
  'app/steplay.ts': [145, 146, 147, 148, 149],
  'app/checkjob.ts': [165, 169, 150, 171, 162],
  'app/checkview.ts': [154, 158, 177],
  'app/versusview.ts': [46, 48, 50, 52, 53],
  'app/worksum.ts': [100, 101, 99, 102, 104, 103],
  'app/worksview.ts': [105, 106],
};
const CORE = [15, 16];
/** 보충 꼴에 걸린 원문(13은 위 표 줄) */
const NEAR: Record<string, Sense> = {
  [SENSE[13]!.key]: { ...SENSE[13]! },
  '패널 가장자리를 끌면 폭(좁은 화면은 높이)이 바뀝니다. 두 번 누르면 처음 크기로': { key: '', what: '창 가르개(정보 탭 조작 줄)', pass: '패널' },
};

// ───────────────────────── (나) CSS 차례 규칙 ─────────────────────────

interface Rule {
  sels: string[];
  body: string;
  media: string[];
}
/** styles.css 규칙 읽기(obscure243·235·241차 꼴 — 주석 뺌, @media 조건 쌓음) */
function readRules(src: string, media: string[] = [], out: Rule[] = []): Rule[] {
  for (let i = 0; ; ) {
    const open = src.indexOf('{', i);
    if (open < 0) return out;
    let depth = 1;
    let j = open + 1;
    for (; j < src.length && depth; j++) depth += src[j] === '{' ? 1 : src[j] === '}' ? -1 : 0;
    const head = src.slice(i, open).trim();
    const inner = src.slice(open + 1, j - 1);
    if (head.startsWith('@media')) readRules(inner, [...media, head.slice(6).trim()], out);
    else if (!head.startsWith('@')) out.push({ sels: head.split(',').map((s) => s.trim()), body: inner, media });
    i = j;
  }
}
const CSS = readFileSync(resolve(SRC, 'app/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** 차례를 바꾸는 선언인지(선언 이름으로 가른다 — border·border-* 는 order가 아니다) */
const reorders = (name: string, value: string): boolean =>
  name === 'order' || /-reverse/.test(value) || /^grid-(area|row|column)(-start|-end)?$/.test(name) || (name === 'position' && /^(absolute|fixed)$/.test(value));
const found = (rules: Rule[]): string[] =>
  rules.flatMap((r) =>
    r.body
      .split(';')
      .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()] as const)
      .filter(([n, v]) => n.length > 0 && reorders(n, v))
      .map(([n, v]) => `${r.media.length ? `@media ${r.media.join(' · ')} ` : ''}${r.sels.join(', ')} { ${n}: ${v} }`),
  );

type Order = '통과' | '알림 영역 관례' | '꾸밈' | '3D 덧그림' | '보이지 않음';
/** progress.md (나) 표 1~28(styles.css 차례 — 그 뒤 더한 것 포함) — [규칙, 판정, 근거] */
const ORDER: [string, Order, string][] = [
  ['.view-host { position: absolute }', '통과', '장면 탭 뒤 둘째 — 화면도 장면 탭 밑'],
  ['.start { position: absolute }', '통과', '문서가 없을 때 stage를 덮는 한 칸 — 띠·장면 탭은 숨음, 안 차례 = DOM'],
  ['@media (max-width: 400px) .recent-meta { grid-column: 2 }', '통과', '아이콘 → 이름 → 크기·시간이 이름 아래 줄 둘째 칸 — 같은 차례'],
  ['.notice { position: absolute }', '알림 영역 관례', 'role=alert — 나타나면 곧 읽히는 혼자 선 알림(화면은 3D 보기 위 가운데)'],
  ['.busy { position: absolute }', '통과', '여는 중 stage를 덮는 카드 하나 — 안 차례 = DOM'],
  ['.dropcover { position: fixed }', '통과', '끌어 놓는 동안만 보이는 덮개 하나(누르는 칸 없음)'],
  ['.menu { position: fixed }', '통과', '열면 초점이 항목으로, Tab·Esc로 닫고 버튼 곁으로 — 읽는 차례가 초점으로 버튼 뒤에 이어짐'],
  ['.resizer::after { position: absolute }', '꾸밈', '가르개 표시'],
  ['.scene-tabs { position: absolute }', '통과', 'stage 첫째 — 화면도 3D 보기 위(44차)'],
  ['.overlay { position: absolute }', '3D 덧그림', '문자·치수·측정 표시 층'],
  ['.overlay-svg { position: absolute }', '3D 덧그림', '〃'],
  ['.overlay-labels { position: absolute }', '3D 덧그림', '〃'],
  ['.scene-frame { position: absolute }', '3D 덧그림', '종횡비를 고정한 장면의 틀 밖 띠 — 글 없음(aria-hidden), 누르기 통과(555차)'],
  ['.trow .twisty::after { position: absolute }', '꾸밈', '누르는 표적 넓힘'],
  ['.measure-bar { position: absolute }', '통과', '3D 보기 뒤 — 화면도 3D 보기 아래 가운데'],
  ['.vcb { position: absolute }', '통과', '띠와 따로 선 이름 붙은 묶음, 띠를 쓰는 화면은 DOM째 띠 안(placeVcb)'],
  ['.vcb-msg { position: absolute }', '통과', '칸에 친 값의 알림 — 칸 뒤가 뜻 차례(aria-describedby)'],
  ['.walk-stick { position: absolute }', '통과', 'Tab 칸이 아닌 따로 선 조작 칸'],
  ['.anno-layer { position: absolute }', '3D 덧그림', '문자·치수 라벨 층'],
  ['.anno-label.is-cut::before { position: absolute }', '3D 덧그림', '치수 글 뒤에서 치수선을 끊는 토막 — 글 없음(553차)'],
  ['.language-control-floating { position: fixed }', '통과', '앱 화면은 제목 막대 끝으로 옮기고 이 class를 뗌(header가 없을 때만)'],
  ['.language-list { position: fixed }', '통과', 'site-kit 메뉴 — 열면 초점이 항목으로, 닫으면 버튼으로'],
  ['.export-dialog { position: absolute }', '통과', '열면 초점이 창 안 PNG 저장 버튼, Esc·닫기로 연 곳으로'],
  // 560차: 낮은 화면(휴대폰 가로)의 3D 파일 저장 창 두 칸 — 왼쪽부터 읽는 차례·Tab 차례 = DOM
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > * { grid-column: 1 / -1 }', '통과', '제목·안내·진행 막대·상태 줄은 두 칸을 다 씀 — 위아래 차례 = DOM(안내 글만 단추 아래)'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-side { grid-column: 1 }', '통과', '형식·모서리 선이 왼쪽 — DOM에서도 먼저'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-side { grid-row: 2 / span 2 }', '통과', '〃'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-side + .ex-side { grid-column: 2 }', '통과', '담을 것·자르기가 오른쪽 — DOM에서도 형식 다음'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-side + .ex-side { grid-row: 2 }', '통과', '〃'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-acts { grid-column: 2 }', '통과', '저장·공유는 담을 것 아래 — Tab 차례도 그 다음'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-acts { grid-row: 3 }', '통과', '〃'],
  // 589차: 조립 그림을 인쇄한 쪽 — 그림 위에 번호(종이에만, 같은 번호가 그 아래의 표에)
  ['.apart-fig img { position: absolute }', '꾸밈', '인쇄한 조립 그림을 부품이 놓인 데만 오려 보임'],
  ['.apart-fig svg { position: absolute }', '꾸밈', '그 그림 위의 번호 — 그림의 일부'],
  // 591차: 작업 묶음의 쪽을 인쇄하기 전에 재는 자리
  ['.pack-frame { position: fixed }', '꾸밈', '화면 밖이고 보이지 않음(aria-hidden) — 재고 나면 뺌'],
  ['.measure-log { position: absolute }', '통과', '펼치기 버튼(aria-controls) 뒤 펼침 내용 — 화면은 띠 위'],
  ['.mb-lockmenu { position: absolute }', '통과', '잠금 버튼(aria-controls) 뒤 띠 끝 — 화면은 띠 위'],
  ['.measure-flash { position: absolute }', '알림 영역 관례', 'role=status 잠깐 알림(글만)'],
  ['.update-bar { position: absolute }', '알림 영역 관례', 'role=status 새 판 알림'],
  ['.sc-backdrop { position: fixed }', '통과', '모달 — 뒤 칸 inert, 열면 초점이 닫기 버튼'],
  // 563차
  // 572차
  ['.ver-row > .cmp-name:first-child { grid-column: 1 / 3 }', '통과', '짝을 정하지 못한 부품의 줄 — 번호 없이 까닭이 첫 두 칸 → 개수, 같은 차례'],
  ['.plate-row > .cmp-name:first-child { grid-column: 1 / 3 }', '통과', '판이 아닌 것의 줄 — 번호 없이 까닭이 첫 두 칸 → 개수, 같은 차례'],
  // 571차
  ['.label { position: absolute }', '통과', '이름표 한 장 — 인쇄 쪽의 칸 차례(왼쪽부터, 위에서 아래로) = DOM'],
  ['.label > div { position: absolute }', '통과', '번호 → 이름 → 크기 → 재질 → 그림 → 결 — 보이는 차례 = DOM'],
  // 601차: 작업장 화면과, 3D를 보는 동안 그리로 돌아가는 단추
  ['.shop { position: fixed }', '통과', '모달 — 뒤 칸 inert, 열면 초점이 닫기 단추. 고르는 칸 → 표시할 것의 차례가 좁은 화면(위 → 아래)과 넓은 화면(왼쪽 → 오른쪽)에서 DOM과 같다'],
  ['.shop-float { position: absolute }', '통과', '3D 보기 칸의 끝에 붙어 읽는 차례도 3D 보기 다음 — 띄우면 초점이 그 단추'],
  // 561차
  ['.cost-line > small { grid-column: 1 / -1 }', '통과', '재료비의 가구마다의 줄 — 이름 → 금액 → 갈래마다의 금액(아래 줄 전체), 같은 차례(598차)'],
  // 605차 견적서
  ['.quote-line > .cost-name { grid-column: 1 / 3 }', '통과', '견적서의 가구 한 줄 — 넣을지와 이름 → 금액, 같은 차례'],
  ['.quote-about { grid-column: 2 / -1 }', '통과', '〃 — 그림 → 크기와 개수'],
  ['.quote-line > .nest-fields, .quote-lack { grid-column: 1 / -1 }', '통과', '〃 — 고치는 칸들 → 값을 넣지 않은 재료(아래 줄 전체)'],
  ['.nest-scrap-row.quote-extra > .cost-amount { grid-column: 1 / 4 }', '통과', '더하는 줄 — 칸 넷 → 금액 → 지우기, 같은 차례'],
  ['.cmp-row small { grid-column: 2 / -1 }', '통과', '견주기 목록 줄 — 견본 → 무엇이 → 이름 → 바뀐 값(아래 줄 둘째 칸부터), 같은 차례'],
  // 587차
  ['.sum-row small { grid-column: 1 / -1 }', '통과', '가공 합계의 줄 — 규격 → 개수 → 길이의 합과 부품 번호(아래 줄 전체), 같은 차례'],
  ['@media (pointer: coarse) .trow .twisty::after { position: absolute }', '꾸밈', '누르는 표적 넓힘'],
  [
    '@media (pointer: coarse) .titlebar .tbtn::after, .language-trigger::after, .toolbar .tbtn::after, .vcb-btn::after, .scene-play::after, .mb-btn::after { position: absolute }',
    '꾸밈',
    '누르는 표적 넓힘',
  ],
  // 323차(WCAG 2.4.1): 건너뛰기 링크 — DOM에서도 제목 막대 맨 앞(쪽 첫 Tab 칸)이고 화면도 제목 막대 왼쪽 위
  ['.skip-link { position: absolute }', '통과', '제목 막대 맨 앞 링크 — 읽는 차례·Tab 차례·보이는 자리가 모두 맨 앞(초점이 든 동안만 보임)'],
];
/** .ts가 넣는 CSS(소스 글) — 차례·자리 바꿈. border·변수 이름의 order(타입 표기)는 잡지 않는다 */
const TS_CSS = /position:\s*(?:absolute|fixed)|\.position = '(?:absolute|fixed)'|style\.order|(?:^|[^-a-zA-Z])order\s*:\s*-?\d|-reverse|grid-(?:area|row|column)\s*:|\.grid(?:Area|Row|Column)|flexDirection/;
/** progress.md (나) 표 T1~T7 — 파일마다 [줄 글, 판정] */
const TS_AT: Record<string, [RegExp, Order][]> = {
  'app/annotations.ts': [[/^\s*s\.position = 'absolute';$/, '3D 덧그림']],
  'app/clipboard.ts': [[/^\s*ta\.style\.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';$/, '보이지 않음']],
  'app/keypick.ts': [[/^\s*el\.style\.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;/, '보이지 않음']],
  // 600차 도면 한 벌: 종이에 놓는 자리(그림 자리 · 그림과 그 위의 치수 · 표제란) — 읽는 차례와 같고 화면에는 나오지 않는다
  'app/sheetlay.ts': [
    [/^\.sheet-slot \{ position: absolute; \}$/, '보이지 않음'],
    [/^\.sheet-fig > \* \{ position: absolute; inset: 0; \}$/, '보이지 않음'],
    [/^\.sheet-strip \{ position: absolute; /, '보이지 않음'],
    [/style: `grid-area:\$\{area\}`/, '보이지 않음'],
  ],
  'app/measure.ts': [
    [/^\s*this\.layer\.style\.cssText = 'position:absolute;inset:0;pointer-events:none;';$/, '3D 덧그림'],
    [/^\s*this\.tip\.style\.cssText = 'position:absolute;left:0;top:0;/, '3D 덧그림'],
    [/^\s*this\.tipBox\.style\.cssText = 'position:absolute;inset:0;/, '3D 덧그림'],
    [/^\s*el\.style\.cssText = `position:absolute;left:\$\{Math\.round\(x\)\}px;/, '3D 덧그림'],
  ],
};

/** marker(그대로의 글) 뒤 첫 「{」부터 짝 「}」까지의 몸통(keytrap249 꼴) */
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

describe('253차 감사 표 — 감각 특성·의미 있는 순서(소스 글·사전 원문·styles.css 규칙)', () => {
  it('(가) 자리·모양·색 낱말이 든 화면 원문이 모두 표(SENSE)에 들고 판정을 가진다 — src 코드 줄·사전 원문 열쇠·보충 꼴, 새 원문은 표에 더해야 통과', () => {
    expect(FILES.length).toBeGreaterThan(40);
    // src 코드 줄(주석 뺌): 파일마다 줄 수와 그 줄이 표 줄의 원문을 그대로(따옴표 안) 담는지
    const lines = grep(WORDS);
    expect(counts(lines)).toEqual(counts(SENSE_AT));
    // 틀 글(`…${식}…`)은 사전 열쇠 꼴({0}…)로 고쳐 댄다
    const quoted = (line: string | undefined): string => {
      let i = 0;
      return (line ?? '').replace(/\$\{[^}]*\}/g, () => `{${i++}}`).replaceAll('`', "'");
    };
    for (const [f, rows] of Object.entries(SENSE_AT)) rows.forEach((n, i) => expect(quoted(lines[f]?.[i]), `표 ${n}번 줄 — ${f}`).toContain(`'${SENSE[n]!.key}'`));
    // 사전 원문 열쇠: 걸린 열쇠 = 표의 원문(253차 16 + 330차 약어 풀이 둘 + 497차 둘 + 564차 여섯 + 565차 둘 + 566차 다섯 + 567차 둘 + 569차 하나 + 570차 아홉 + 572차 여덟, 코어 글 둘은 src에 따로 선 글이 없다 — 뷰 큐브 면·표준 뷰 메뉴는 core-split·i18n-name176이 본다)
    expect(KEYS.filter((k) => WORDS.test(k)).sort()).toEqual(Object.values(SENSE).map((r) => r.key).sort());
    const all = FILES.map(read).join('\n');
    for (const n of CORE) expect(all.includes(`'${SENSE[n]!.key}'`), SENSE[n]!.key).toBe(false);
    // 보충 꼴(지시문 grep 밖 — 자리 낱말과 화면 칸 이름이 붙은 꼴): 걸린 열쇠 = 표 13번과 패널 가장자리 줄
    expect(KEYS.filter((k) => NEAR_A.test(k) || NEAR_B.test(k)).sort()).toEqual(Object.keys(NEAR).sort());
    // 판정: 통과는 함께 있는 보이는 이름이 원문 안에, 셈 밖은 갈래 — 둘 중 하나만
    for (const [n, r] of [...Object.entries(SENSE), ...Object.entries(NEAR)]) {
      expect(!!r.what && !!r.pass !== !!r.out, n).toBe(true);
      if (r.pass) expect((r.key || n).includes(r.pass), n).toBe(true);
    }
    // 셈: 원문 98 = 통과 3(33·45·98) · 실패 0 · 셈 밖 95(3D 방향 이름 5·마우스 버튼 4·모형 안 이름 5·축 이름 2·조작 방향 3·색 값 이름 1·부품의 변 66·부품의 모양 9 — 17·18은 330차 약어 풀이,
    // 19·20은 497차 화면 옮기기 메뉴 항목, 21~26은 564차 옆면 구멍, 27·28은 565차 재단 배치, 29~32는 566차 옆면 홈, 34·35는 567차 끝이 둥근 홈, 36은 569차 한쪽 끝만 둥근 홈, 37~44는 570차 바닥이 둥근 홈과 둥근 쪽, 45는 570차 남는 토막, 46~53은 572차 두 판의 부품 견주기, 54는 573차 V홈 등, 57·58은 577차 재단한 판의 자리, 59~80은 579차 각재, 81~88은 580차 크기가 바뀐 부품, 89~97은 581차 비스듬히 자른 각재를 놓은 차례, 98은 582차 묶음마다 다른 원재 길이), 보충 꼴 통과 1
    // 99~106은 586차 가공 합계의 갈래와 까닭, 107~112는 588차 넓은 면 가공의 꼴과 가공 도면, 118~129는 591차 각재의 여섯 면 도면, 130·131은 적지 못한 치수의 자리, 140~144는 599차 재단 의뢰표의 칸
    const by = (o: Out): number[] =>
      Object.entries(SENSE)
        .filter(([, r]) => r.out === o)
        .map(([n]) => Number(n));
    expect(Object.keys(SENSE).map(Number)).toEqual(Array.from({ length: 190 }, (_, i) => i + 1));
    expect([by('3D 방향 이름'), by('마우스 버튼'), by('모형 안 이름'), by('축 이름'), by('조작 방향'), by('색 값 이름'), by('부품의 변'), by('부품의 모양')]).toEqual([[1, 5, 11, 15, 16, 113, 114, 115, 116, 117, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 178, 179, 180, 181, 182, 183, 184, 185, 186, 188, 189], [2, 4, 13, 14], [6, 7, 8, 9, 10, 132], [3, 17], [12, 19, 20], [18], [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 50, 51, 52, 53, 54, 55, 56, 57, 58, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 110, 111, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 129, 130, 131, 135, 137, 139, 140, 141, 142, 143, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174, 175, 176, 177], [46, 47, 48, 49, 59, 60, 78, 79, 80, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 112, 128, 134, 136, 138, 144, 187]]);
    expect(Object.values(NEAR).filter((r) => r.pass).length).toBe(1);
    // 판정 근거: 창 가르개는 보이는 「패널」과 접근 이름 「패널 크기 바꾸기」를 가진다, 마우스 버튼 줄은 마우스 기기에서만 보인다(처음 화면 키 줄·바로 가기 안내 끝 줄)
    const app = read('app/app.ts');
    expect(app).toContain(`'aria-label': '패널 크기 바꾸기(끌기·누르기·화살표 키, 두 번 누르면 처음 크기)',`);
    expect(read('app/infotab.ts')).toContain(`h('li', {}, '패널 가장자리를 끌면 폭(좁은 화면은 높이)이 바뀝니다. 두 번 누르면 처음 크기로'),`);
    expect(app).toContain(`h('p', { class: 'keys fine-only' }, '${SENSE[2]!.key}'),`);
    expect(read('app/shortcuts.ts')).toContain(`h('p', { class: 'sc-note fine-only' }, '${SENSE[14]!.key}'),`);
    // 셈이 비지 않는 대조: 자리·모양·색만으로 부르는 꼴은 잡고, 주석 속 낱말은 잡지 않는다
    for (const s of ['오른쪽 위 버튼을 누르세요', '빨간 칸을 고르세요', '동그란 아이콘', '아래의 목록']) expect(WORDS.test(s), s).toBe(true);
    for (const s of ['아래 띠에서 고르세요', '오른쪽 위 버튼', '패널 아래 줄', '도구 막대 끝']) expect(NEAR_A.test(s) || NEAR_B.test(s), s).toBe(true);
    expect(code("// 오른쪽 패널\nconst a = '빨강';")).not.toMatch(WORDS);
    expect(code("/** 왼쪽 위 원점 */\nconst a = 1;")).not.toMatch(WORDS);
  });

  it('(나) 차례를 바꾸는 CSS 규칙이 모두 표(ORDER·TS_CSS)에 들고 판정을 가진다 — styles.css 선언 이름으로 가름(border는 order가 아님), 새 규칙은 표에 더해야 통과', () => {
    const rules = readRules(CSS);
    expect(rules.length).toBeGreaterThan(300);
    expect(found(rules)).toEqual(ORDER.map(([r]) => r));
    // .ts가 넣는 CSS
    const ts = grep(TS_CSS);
    expect(counts(ts)).toEqual(counts(TS_AT));
    for (const [f, rows] of Object.entries(TS_AT)) rows.forEach(([re], i) => expect(ts[f]?.[i], `${f} ${i + 1}`).toMatch(re));
    // 셈: 605차 견적서의 넷(통과 46~49번 — 그 뒤의 번호는 넷씩 밀림). 그 앞의 styles.css 48 = 598차 재료비의 가구마다의 줄(통과 45번) · 591차 작업 묶음을 재는 자리(꾸밈 33번 — 그 뒤의 번호는 하나씩 밀림) · 589차 조립 그림의 인쇄 쪽 둘(꾸밈) · 통과 31(587차 가공 합계의 줄 41번, 572차 짝을 정하지 못한 줄 36번, 563차 판이 아닌 것의 줄 37번, 571차 이름표 38·39번, 561차 견주기 줄 40번, 323차 건너뛰기 링크 44번, 560차 낮은 화면의 저장 창 24~30번) · 실패 0 · 셈 밖 13(알림 영역 관례 3·꾸밈 4·3D 덧그림 6 — 553차 치수선 토막 20번, 555차 장면 틀 띠 13번), .ts 7 = 셈 밖 7(3D 덧그림 5·보이지 않음 2)
    const n = (o: Order): number[] => ORDER.flatMap(([, v], i) => (v === o ? [i + 1] : []));
    expect([n('통과'), n('알림 영역 관례'), n('꾸밈'), n('3D 덧그림'), n('보이지 않음')]).toEqual([
      [1, 2, 3, 5, 6, 7, 9, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 34, 35, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 54],
      [4, 36, 37],
      [8, 14, 31, 32, 33, 52, 53],
      [10, 11, 12, 13, 19, 20],
      [],
    ]);
    for (const [r, , why] of ORDER) expect(why.length, r).toBeGreaterThan(0);
    const tsv = Object.values(TS_AT).flat().map(([, v]) => v);
    expect([tsv.filter((v) => v === '3D 덧그림').length, tsv.filter((v) => v === '보이지 않음').length]).toEqual([5, 6]);
    // 셈이 비지 않는 대조: order·-reverse·grid 자리·absolute는 잡고, border·relative·sticky는 잡지 않는다
    const t = (s: string): string[] => found(readRules(s));
    expect(t('.a { border: 1px solid; order: 2 } .b { flex-direction: row-reverse } .c { grid-row: 1 / 3 } @media (x) { .d { position: fixed } }')).toEqual([
      '.a { order: 2 }',
      '.b { flex-direction: row-reverse }',
      '.c { grid-row: 1 / 3 }',
      '@media (x) .d { position: fixed }',
    ]);
    expect(t('.a { border-bottom: 0; position: relative } .b { position: sticky; z-index: 3 }')).toEqual([]);
    expect(TS_CSS.test(`el.style.cssText = 'border:0;order:2'`) && !TS_CSS.test(`el.style.cssText = 'border:0'`) && !TS_CSS.test('const order: number[] = [];')).toBe(true);
  });

  it('(나) 판정 근거: 3D 보기 칸의 DOM 차례·띠 안 차례·떠 있는 창과 메뉴의 초점 이동·모달 inert·알림 칸 역할(소스 글)', () => {
    const app = read('app/app.ts');
    // stage DOM 차례: 장면 탭(화면 위) → 알림(장면 탭 아래 — 332차 navorder332: 화면 위인데 아래 띠 뒤였다) → 새 판 띠(화면 위 — 494차 C27: 전에는 덮개 뒤 DOM 끝,
    // z를 덮개 7보다 큰 8로 해 쌓임은 그대로) → 3D 보기 → 띠 셋(화면 아래 가운데) → 측정값 칸 → 조이스틱 → 처음 화면 → 여는 중, 그림 저장 창은 stage 끝에 붙음
    expect(app).toContain(`const stage = h('div', { class: 'stage' }, sceneTabs, notice, updateBar, viewHost, measureBar, selBar, camBar, this.vcb.el, this.stick.el, start, busy);`);
    expect(app).toMatch(/new m\.ExportDialog\([^\n]*, stage\);/);
    // 측정 띠 안: 결과 글 → 버튼 → 기록 목록(펼치기 버튼 aria-controls) → 잠깐 알림, 잠글 방향 줄은 띠 끝(잠금 버튼 aria-controls), 띠 안 측정값 칸은 버튼 뒤 기록 앞
    expect(app).toMatch(/'aria-label': '측정', hidden: true \},\s*measureText,\s*h\('div', \{ class: 'mb-acts' \}, measureGuide, measureLock, measureCopy, measureLogBtn, measureClear, measureClose\),\s*measureLogEl,\s*measureFlash,\s*\);/);
    expect(app).toContain(`'aria-controls': 'measure-log'`);
    expect(app).toContain('tool.mountLockMenu(this.els.measureBar, this.els.measureLock);');
    const lock = body(read('app/measure.ts'), '  mountLockMenu(host: HTMLElement, owner?: HTMLElement): void {');
    expect(lock).toContain(`owner.setAttribute('aria-controls', m.id);`);
    expect(lock.trimEnd()).toMatch(/host\.append\(m\);\s*\}$/);
    expect(body(app, '  private placeVcb(): void {')).toContain('if (band) host.insertBefore(this.vcb.el, this.els.measureLog);');
    // 측정값 칸 안: 이름표 → 칸 → 버튼 → 알림 말풍선(칸에서 aria-describedby)
    const vcb = read('app/vcb.ts');
    expect(vcb).toMatch(/'aria-label': '측정값', hidden: true, novalidate: true \},\s*this\.label,\s*this\.input,\s*go,\s*this\.delBtn,\s*this\.clearBtn,\s*this\.msg,\s*\);/);
    expect(vcb).toContain("'aria-describedby': `${id}-msg`,");
    // 최근 문서 줄: 아이콘 → 이름 → 크기·시간(좁은 화면은 이름 아래 줄)
    expect(app).toMatch(/\{ class: 'recent-open' \},\s*h\('span', \{ class: 'recent-icon'[^\n]*\n\s*h\('span', \{ class: 'recent-name'[^\n]*\n\s*h\('span', \{ class: 'recent-meta' \}/);
    // 메뉴·겹친 것 목록: body 끝에 붙인 뒤 초점이 항목으로
    const menu = body(app, '  private openMenu(btn: HTMLButtonElement, label: string, items: MenuItem[]): void {');
    expect(menu.indexOf('document.body.append(menu);')).toBeGreaterThan(-1);
    expect(menu.indexOf('as HTMLElement | null)?.focus();')).toBeGreaterThan(menu.indexOf('document.body.append(menu);'));
    const pick = read('app/picklist.ts');
    expect(pick.indexOf('?.focus({ preventScroll: true });', pick.indexOf('document.body.append(menu);'))).toBeGreaterThan(-1);
    // 그림 저장 창: 붙인 뒤 초점이 창 안 PNG 저장 버튼으로
    expect(read('app/exporter.ts')).toMatch(/this\.parent\.append\(el\);\s*this\.el = el;\s*el\.querySelector<HTMLElement>\('button\.primary'\)\?\.focus\(\);/);
    // 바로 가기 안내: 뒤 칸 inert, 붙인 뒤 초점이 닫기 버튼
    const sc = read('app/shortcuts.ts');
    expect(sc).toContain(`for (const el of back) el.setAttribute('inert', '');`);
    expect(sc).toMatch(/parent\.append\(backdrop\);\s*closeBtn\.focus\(\);/);
    // 언어 고르기: 제목 막대가 있으면 그 끝으로 옮기고 떠 있는 class를 뗀다(앱은 제목 막대 header가 늘 있음)
    const i18n = read('app/i18n.ts');
    expect(i18n).toContain(`const host = root.querySelector('.titlebar, .topbar, header');`);
    expect(i18n).toContain(`if (host) { control.element.classList.remove('language-control-floating'); if (control.element.parentNode !== host) host.append(control.element); }`);
    expect(app).toMatch(/'header',\s*\{ class: 'titlebar', 'aria-owns': 'view-tools' \},/);
    // 조이스틱은 Tab 칸이 아니다
    expect(read('app/joystick.ts')).not.toMatch(/tabindex|\.focus\(/);
    // 알림 영역 관례의 셋: 알림 상자 role=alert, 새 판 띠·잠깐 알림 role=status
    expect(app).toContain(`const notice = h('div', { class: 'notice', role: 'alert', hidden: true });`);
    expect(app).toContain(`{ class: 'update-bar', role: 'status', hidden: true },`);
    expect(app).toContain(`const measureFlash = h('div', { class: 'measure-flash', role: 'status', hidden: true });`);
  });
});
