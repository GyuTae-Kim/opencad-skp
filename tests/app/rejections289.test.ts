// @vitest-environment jsdom
/**
 * 289차: 처리하지 않은 약속 거절·잡히지 않은 오류 전수 감사(STEP 286·NC 274·DWG 397차와 같은 주제). 259차 클립보드·267차 워커·284차 복사처럼
 * 한 곳씩 고쳐 온 「거절이 조용히 버려져 단추를 눌러도 아무 일 없음」을 한 번에 훑는다(.runtime/r289/progress.md 표 A — 자리 33·전역 1, 어김 0).
 * 정적: src/app의 `void` 부름(약속을 버리는 자리)마다 거절을 어떻게 받는지 표로 고정한다 — 그 자리 문장 안 두 갈래·catch, 또는 부르는 함수가 안에서 다 잡음
 * (그 함수 본문의 catch), 또는 코어·site-kit 계약(거절 없음 — 근거), 또는 약속이 아님. 표 밖 새 `void` 자리가 생기면 실패한다(새 자리는 판정한 뒤 표에).
 * 전역 unhandledrejection·error 듣개는 두지 않는다(289차 판단 「콘솔만」 — 일반 실패 원문이 사전에 없고 코어·site-kit·확장 프로그램 것을 가를 수 없다).
 * 실제 앱(jsdom — 실제 해석 워커 모듈을 같은 스레드 흉내로, 실제 코어 뷰어 — 가짜 WebGL2): 문서 하나를 연 뒤 I/O 약속을 하나씩 거절시켜
 * (해석 워커 오류 답·죽음, 주소 받기 거절·404, 최근 문서 IndexedDB 거절, 코어 toBlob 거절 — vi.spyOn(…).mockRejectedValue, 전체 화면 거절)
 * 알림 글·덮개·aria-busy·disabled가 풀리는지, 문서·장면 탭·패널·안내 차례·제목·주소가 반쯤 바뀌지 않는지, 잡히지 않은 거부 0을 본다 — 어긴 것 목록 전체를 메시지로.
 * 파일 끝에 가짜(워커·임시 주소·관찰자·그림 틀·전역 stub·spy)를 되돌린다(공용 규칙 18번 — 19번 공용 설정과 함께).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import { RecentStore, type RecentBackend, type RecentEntry } from '../../src/app/recent';
import type { SkpDoc } from '../../src/app/doc';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
/** 시험 도우미·워커 흉내가 쓰는 시계 */
const realTimeout = setTimeout;

// ───────────────────────── 정적: `void` 자리 표 ─────────────────────────

/** 거절을 받는 꼴: near — 그 자리 문장 안(두 갈래·catch), inner — 부르는 함수 본문(파일·함수 이름, 기본 /catch/), core — 코어·site-kit 계약, sync — 약속이 아님 */
interface How {
  n: number;
  near?: RegExp;
  inner?: [string, string, RegExp?][];
  core?: string;
  sync?: [string, string];
}
const OPEN_BLOB: [string, string] = ['src/app/app.ts', 'openBlob'];
const KEEP_RECENT: [string, string] = ['src/app/app.ts', 'keepRecent'];
const LIST: [string, string] = ['src/app/recent.ts', 'list'];
const CATCH_NONE = /\.catch\(\(\) => \{\}\)/;
/** 파일 · `void` 뒤 부름 → 셈·받는 꼴(표 A의 P 번호) */
const VOID_SITES: Record<string, How> = {
  // P1 예제 열기(도구 막대·처음 화면): import·만들기는 openSample의 try, 뒤는 openBlob의 try
  'app.ts this.openSample': { n: 2, inner: [['src/app/app.ts', 'openSample'], OPEN_BLOB] },
  // P2 파일 고르기(305차: 끌어 놓기는 아래 openFirst — 넣은 화면의 부모 파일과 함께 씀)
  'app.ts this.openFile': { n: 1, inner: [OPEN_BLOB, KEEP_RECENT] },
  // P2 끌어 놓기(305차): openFirst는 openFile을 기다린 뒤 가벼운 안내(동기)만 — 거절은 openFile과 같은 길(openBlob의 try·keepRecent의 catch)
  'app.ts this.openFirst': { n: 1, inner: [['src/app/app.ts', 'openFirst', /await this\.openFile\(f\)/], OPEN_BLOB, KEEP_RECENT] },
  // P5 최근 문서 모두 지우기·한 줄 지우기(못 지우면 그대로 — 258차). 317차: dropRecent가 지우기 전에 되돌릴 줄·바이트를 쥐고(hold) 지운 뒤 다시 그린다 —
  // 몸은 안에서 다 잡는 부름(hold·remove·clear·list)만 기다리고, 되돌리기 단추는 hold가 돌려준 함수(그 안 try·catch) 뒤 다시 그림.
  // 364차: 「모두 지우기」는 누를 때 모습(snapshot)을 읽고 그것만 지움(clearSeen — 바뀐 것이 없으면 clear) — 둘 다 안에서 다 잡음
  'app.ts this.dropRecent': {
    n: 2,
    inner: [
      ['src/app/app.ts', 'dropRecent', /\n\s*await \(id \? r\.remove\(id\) : r\.clearSeen\(seen\)\);/],
      ['src/app/recent.ts', 'hold', /\} catch \{[\s\S]*\} catch \{/],
      ['src/app/recent.ts', 'remove'],
      ['src/app/recent.ts', 'clear'],
      ['src/app/recent.ts', 'snapshot'],
      ['src/app/recent.ts', 'clearSeen'],
      LIST,
    ],
  },
  // P6 최근 목록 다시 그리기·저장·남은 공유 사본 지우기. 375차: 탭이 다시 보일 때 처음 화면 목록 다시 그리기 하나(조이스틱 숨김 듣기의 보임 갈래 — recenttime375)
  'app.ts this.refreshRecent': { n: 4, inner: [LIST] },
  // 485차 +1: 주소로 연 파일도 최근 문서에(openUrl — 파일 열기와 같은 keepRecent의 catch)
  'app.ts this.keepRecent': { n: 2, inner: [KEEP_RECENT] },
  'app.ts this.recent.sweepShared': { n: 1, inner: [['src/app/recent.ts', 'sweepShared']] },
  // P3 최근 문서 다시 열기
  'app.ts this.openRecent': { n: 1, inner: [['src/app/recent.ts', 'open'], OPEN_BLOB] },
  // P7 미리 받기(실패는 처음 켤 때 알림)
  'app.ts loadViewerCore': { n: 1, near: /\.catch\(\(\) => undefined\)/ },
  'app.ts loadMeasure': { n: 1, near: /\.catch\(\(\) => undefined\)/ },
  'app.ts this.ensureMeasureTool': { n: 1, near: /\.catch\(\(\) => undefined\)/ },
  // P8 놓기 조각(받지 못하면 문맥 잃음 안내 없이)
  'app.ts loadRelease': { n: 1, near: /\(\) => undefined,/ },
  // P9·P13·P14 치수 끝 표시·그림 저장·바로 가기 조각. 유입 ④-2 +1: 공유용 HTML 조각(받지 못하면 loadFailed — 만들기·저장 실패는 그 안 try의 알림).
  // 유입 ⑤ +1: 위챗 알림 띠 조각(위챗 안에서만 — 받지 못하면 띠 없이). 558차 +1: 컴포넌트 목록 CSV 조각(받지 못하면 loadFailed)
  // 559차 +1: 3D 파일 저장 창 조각(받지 못하면 loadFailed)
  // 561차 +1: 앞 판과 견주기 조각(받지 못하면 loadFailed)
  // 563차 +1: 판 부품 목록 조각(받지 못하면 loadFailed)
  'app.ts import': { n: 10, near: /\(\) => undefined,|\(e: unknown\) => this\.loadFailed\(/ },
  // 561차: 다른 SKP 견주기(읽기·셈의 try·catch — 실패는 견주기 탭의 상태 줄과 알림)
  'app.ts d.compare.start': { n: 1, inner: [['src/app/compareview.ts', 'start', /await client\.compare\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  // 563차: 판 부품 찾기(만들기의 try·catch — 실패는 판 부품 탭의 상태 줄과 알림)
  'app.ts d.plates.start': { n: 1, inner: [['src/app/platesview.ts', 'start', /await maker\.make\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'platesview.ts this.start': { n: 3, inner: [['src/app/platesview.ts', 'start', /await maker\.make\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  // 572차: 앞 판의 부품과 견주기(만들기의 try·catch — 실패는 「앞 판과 견준 부품」의 상태 줄과 알림)
  'platesview.ts this.saveDxf': { n: 1, inner: [['src/app/platesview.ts', 'tapedDxf', /await new Promise[\s\S]*\} catch \(e\) \{[\s\S]*this\.said = /]] },
  // 589차: 조립 그림 조각 받기(try·catch — 실패는 앱의 받지 못한 알림)
  'platesview.ts this.toggleApart': { n: 2, inner: [['src/app/platesview.ts', 'getApart', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 590차: 치수 도면 조각 받기(〃)와 DXF 적기(try·catch — 실패는 묶음의 상태 줄)
  'platesview.ts this.toggleSizes': { n: 2, inner: [['src/app/platesview.ts', 'getSizes', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 591차: 작업 묶음 조각 받기(〃)와 쪽 만들기(try·catch — 실패는 묶음의 까닭 줄)
  // 592차: 가구 나누기 조각 받기(〃)와 나누기(try·catch — 실패는 묶음의 까닭 줄, ready는 거절하지 않고 false)
  'platesview.ts this.toggleFurn': { n: 2, inner: [['src/app/platesview.ts', 'getFurn', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 596차: 철물 목록 조각 받기(〃)와 세기(try·catch — 실패는 묶음의 까닭 줄, ready는 거절하지 않는다)
  'platesview.ts this.toggleGoods': { n: 2, inner: [['src/app/platesview.ts', 'getGoods', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 597차: 고른 것 적기(ready 뒤에 적는다 — 〃)와 목록을 다시 빼기(조각을 받지 못하면 알리고, 나누기와 세기는 거절하지 않는다), 다시 견주기
  'goodsview.ts this.furn.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'platesview.ts this.repick': { n: 3, inner: [['src/app/platesview.ts', 'getFurn', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/], ['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'versusview.ts this.start': { n: 1, inner: [['src/app/versusview.ts', 'start', /await maker\.make\([\s\S]*\} catch \(e\) \{[\s\S]*failed = /]] },
  // 598차: 재료비 셈 조각 받기(〃), 가구를 나누고 철물을 셀 때까지 기다리기(둘 다 거절하지 않는다), 이 파일에 적기(〃), 값 파일 읽기(읽지 못하면 받지 않은 까닭의 글)
  'platesview.ts this.toggleCost': { n: 2, inner: [['src/app/platesview.ts', 'getCost', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'costview.ts this.ready': { n: 1, inner: [['src/app/goodsview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /], ['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'costview.ts this.furn.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'costview.ts this.take': { n: 1, inner: [['src/app/costview.ts', 'take', /await file\.text\(\)[\s\S]*\} catch \(e\) \{/]] },
  // 599차: 재단 의뢰표 조각 받기(〃), 가구를 나눌 때까지(거절하지 않는다), 엑셀 파일 만들기와 서식 파일 읽기(try·catch — 실패는 묶음의 상태 줄), 복사(copyText는 거절하지 않고 false)
  'platesview.ts this.toggleOrders': { n: 3, inner: [['src/app/platesview.ts', 'toggleOrders', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'orderview.ts this.furn.ready': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'orderview.ts this.saveXlsx': { n: 1, inner: [['src/app/orderview.ts', 'saveXlsx', /await this\.xlsx\([\s\S]*\} catch \(e\) \{[\s\S]*this\.said = /]] },
  'orderview.ts this.take': { n: 1, inner: [['src/app/orderview.ts', 'take', /await file\.text\(\)[\s\S]*\} catch \(e\) \{/]] },
  'orderview.ts copyText': { n: 1, inner: [['src/app/clipboard.ts', 'copyText', /await navigator\.clipboard[\s\S]*\} catch \{/]] },
  // 600차: 업체의 견본 읽기(try·catch — 까닭은 묶음의 상태 줄), 도면 한 벌의 재기(try·catch — 재지 못한 장면은 장면의 틀에 맞춘다)와 인쇄 · DXF(work가 받아 묶음의 까닭 칸에)
  'orderview.ts this.look': { n: 1, inner: [['src/app/ordersample.ts', 'read', /await file\.arrayBuffer\(\)[\s\S]*\} catch \(e\) \{/]] },
  'sheetsview.ts this.measure': { n: 3, inner: [['src/app/sheetsview.ts', 'measure', /await pace\([\s\S]*\} catch \(e\) \{/]] },
  'sheetsview.ts this.work': { n: 2, inner: [['src/app/sheetsview.ts', 'work', /await run\([\s\S]*\} catch \(e\) \{[\s\S]*this\.error = failed/]] },
  // 601차: 작업장 조각 받기(〃), 가구를 나눌 때까지(거절하지 않는다), 화면 켜 두기(try·catch — 안 되면 안 된다고 적는다)와 놓기(거절을 받는다), 앉히기(nestview의 try·catch — 실패는 까닭 글), 표시 파일 읽기(try·catch — 까닭은 탭의 상태 줄). 표와 숨길 구간에 적는 것은 약속이 아니다
  'platesview.ts this.getShop': { n: 1, inner: [['src/app/platesview.ts', 'getShop', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 603차 +1: 조립 설명서의 조각을 받지 못했을 때 작업장 다시 열기. 608차 +1: 설치도의 조각
  'platesview.ts this.openShop': { n: 6, inner: [['src/app/platesview.ts', 'getShop', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 603차: 조립 설명서의 조각 받기(〃), 차례대로 붙이기(try·catch — 까닭은 상태 줄), 고친 차례 적기(ready는 거절하지 않는다), 인쇄(try·catch — 까닭은 묶음의 까닭 줄)
  'platesview.ts this.toggleSteps': { n: 2, inner: [['src/app/platesview.ts', 'getSteps', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'shopview.ts this.openSteps': { n: 2, inner: [['src/app/shopview.ts', 'openSteps', /await view\?\.planOf\([\s\S]*\} catch \(e\) \{/]] },
  // 604차: 만들기 전 점검의 조각 받기(〃), 점검(try·catch — 까닭은 묶음의 까닭 줄), 인쇄(〃)
  'platesview.ts this.toggleChecks': { n: 2, inner: [['src/app/platesview.ts', 'getChecks', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 608차: 설치도의 조각 받기(〃), 다시 재기(try·catch — 까닭은 묶음의 자리에), 고른 것과 차례 적기(가구 나누기의 ready — 거절하지 않는다), 인쇄와 그림(try·catch — 까닭은 상태 줄과 그림 자리에), 작업장 화면에서 받기(〃). 나머지 셋은 배열에 더하는 줄이다(약속이 아니다)
  'platesview.ts this.toggleInstalls': { n: 2, inner: [['src/app/platesview.ts', 'getInstalls', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'installview.ts this.run': { n: 2, inner: [['src/app/installview.ts', 'measure', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'installview.ts this.save': { n: 3, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'installview.ts this.move': { n: 2, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'installview.ts this.print': { n: 1, inner: [['src/app/installview.ts', 'print', /await this\.pictures\([\s\S]*\} catch \(e\) \{[\s\S]*this\.said = /]] },
  'installview.ts this.paint': { n: 1, inner: [['src/app/installview.ts', 'paint', /await this\.pictures\([\s\S]*\} catch \(e\) \{/]] },
  'shopview.ts this.getInstalls': { n: 1, inner: [['src/app/platesview.ts', 'getInstalls', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 609차: 여러 현장 함께 재단의 조각 받기(〃), 이 파일과 다른 파일의 부품 모으기(catch — 까닭은 묶음의 까닭 줄), 저장한 모음 열기와 다른 현장으로 더하기(기억은 거절하지 않는다), 인쇄(try·catch — 〃), 브라우저에 두기(거절하지 않고 false). 설치도의 DXF(try·catch — 까닭은 상태 줄)
  'platesview.ts this.togglePool': { n: 2, inner: [['src/app/platesview.ts', 'getPool', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 610차: 가진 재료와 발주의 조각 받기(〃), 모을 때 철물 목록의 조각 받기(〃 — 앞의 것과 같은 자리), 엑셀 파일 만들기와 장부 CSV 읽기(try·catch — 까닭은 묶음의 까닭 줄), 장부 파일 읽기(글로 읽지 못하면 받지 않은 까닭의 글)
  'platesview.ts this.toggleStock': { n: 2, inner: [['src/app/platesview.ts', 'getStock', /await Promise\.all\(\[import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'platesview.ts this.getStock': { n: 1, inner: [['src/app/platesview.ts', 'getStock', /await Promise\.all\(\[import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'stockview.ts this.saveXlsx': { n: 1, inner: [['src/app/stockview.ts', 'saveXlsx', /await xlsx\([\s\S]*\} catch \(e\) \{[\s\S]*this\.fail\(/]] },
  'stockview.ts this.take': { n: 1, inner: [['src/app/stockview.ts', 'take', /await file\.arrayBuffer\(\)[\s\S]*\} catch \(e\) \{/]] },
  'stockview.ts this.open': { n: 1, inner: [['src/app/stockview.ts', 'open', /await file\.text\(\)\.catch\(/]] },
  // 611차: 무늬 잇기의 조각 받기(〃), 앞을 보는 판 찾기와 나눌 데마다의 장수 세기(try·catch — 까닭은 상태 줄, 장수는 적지 않는다), 고른 것 적기(〃)
  'platesview.ts this.getMatch': { n: 2, inner: [['src/app/platesview.ts', 'getMatch', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 613차 철물 구멍의 틀: 조각을 받지 못하면 host.failed가 알리고, 견주지 못하면 그 묶음에 적는다. 읽을 수 없는 파일은 그렇다고 말한다
  'platesview.ts this.getSets': { n: 1, inner: [['src/app/platesview.ts', 'getSets', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'platesview.ts this.toggleSets': { n: 2, inner: [['src/app/platesview.ts', 'getSets', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'setsview.ts this.ready': { n: 1, inner: [['src/app/setsview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed\] = /]] },
  'setsview.ts this.again': { n: 2, inner: [['src/app/setsview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed\] = /]] },
  'setsview.ts this.take': { n: 1, inner: [['src/app/setsview.ts', 'take', /await file\.text\(\)\);\s*\} catch \(e\) \{/]] },
  // 614차 크기를 바꾼 가구: 조각을 받지 못하면 host.failed가, 가구를 열지 못하면 알림이 말하고, 재거나 짓지 못하면 그 묶음에 적는다
  'platesview.ts this.toggleResize': { n: 2, inner: [['src/app/platesview.ts', 'getResizer', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'platesview.ts this.openSized': { n: 1, inner: [['src/app/platesview.ts', 'openInner', /await make\([\s\S]*\} catch \(e\) \{[\s\S]*host\.notify\(/]] },
  // 615차
  'platesview.ts this.openFinish': { n: 1, inner: [['src/app/platesview.ts', 'openInner', /await make\([\s\S]*\} catch \(e\) \{[\s\S]*host\.notify\(/]] },
  'platesview.ts this.toggleFinish': { n: 2, inner: [['src/app/platesview.ts', 'getFinish', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'finishview.ts this.think': { n: 2, inner: [['src/app/finishview.ts', 'think', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'finishview.ts this.furn.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'finishview.ts this.line': { n: 1, inner: [['src/app/finishview.ts', 'line', /await pace\([\s\S]*\} catch \(e\) \{/]] },
  'finishview.ts this.run': { n: 1, inner: [['src/app/finishview.ts', 'run', /await host\.trial\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'finishview.ts this.show': { n: 1, inner: [['src/app/platesview.ts', 'makeAs', /await maker\.make\([\s\S]*\} catch \(e\) \{/]] },
  'finishview.ts this.pitch': { n: 2, inner: [['src/app/finishview.ts', 'pitch', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 617차 우리 장으로 벽 채우기: 보관함과 채우던 벽은 막히면 이 창에서만 쓰고 던지지 않는다
  // 618차: 크기를 바꾼 가구의 조각을 받지 못하면 그 알림, 재다 잘못되면 그 묶음의 까닭 글
  'platesview.ts this.widen': { n: 1, inner: [['src/app/platesview.ts', 'getResizer', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/], ['src/app/resizeview.ts', 'measure', /await this\.furn\.ready\(\)[\s\S]*\} catch \(e\) \{/]] },
  'platesview.ts this.toggleRuns': { n: 2, inner: [['src/app/platesview.ts', 'getRuns', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'platesview.ts this.openRun': { n: 1, inner: [['src/app/platesview.ts', 'openInner', /await make\([\s\S]*\} catch \(e\) \{[\s\S]*host\.notify\(/]] },
  'platesview.ts runs.open': { n: 1, inner: [['src/app/cabstore.ts', 'loadCabs', /await run\([\s\S]*\} catch \{/]] },
  'runview.ts this.measure': { n: 6, inner: [['src/app/runview.ts', 'sizing', /await this\.unitNow\([\s\S]*\} catch \(e\) \{/]] },
  'runview.ts saveDraft': { n: 2, inner: [['src/app/cabstore.ts', 'saveDraft', /await run\([\s\S]*\} catch \{/]] },
  'runview.ts this.make': { n: 2, inner: [['src/app/runview.ts', 'make', /await this\.build\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed\] = /]] },
  'runview.ts this.keep': { n: 1, inner: [['src/app/runview.ts', 'keep', /await this\.host\.keep\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed\] = /]] },
  'runview.ts this.drop': { n: 1, inner: [['src/app/cabstore.ts', 'saveCabs', /await run\([\s\S]*\} catch \{/]] },
  'runview.ts this.load': { n: 1, inner: [['src/app/runview.ts', 'load', /await file\.text\(\)\.catch\(/], ['src/app/cabstore.ts', 'saveCabs', /await run\([\s\S]*\} catch \{/]] },
  // 616차 재질의 그림(읽기와 적기는 막히면 이 창에서만 쓰고 던지지 않는다)과 현장 벽에 맞추기
  'finishview.ts loadPics': { n: 1, inner: [['src/app/finishpics.ts', 'loadPics', /await run<unknown>\([\s\S]*\} catch \{/]] },
  'finishview.ts savePic': { n: 1, inner: [['src/app/finishpics.ts', 'savePic', /await \(pic \? run\([\s\S]*\} catch \{/]] },
  'finishview.ts this.takePic': { n: 1, inner: [['src/app/finishview.ts', 'takePic', /await takePic\([\s\S]*\} catch \(e\) \{/]] },
  // 628차: 고친 가구를 차례로 짓기 — 여는 것과 모으는 것은 저마다 안에서 받고, 짓는 절도 까닭을 적고 false를 준다
  'platesview.ts this.link': { n: 4, inner: [['src/app/platesview.ts', 'openInner', /await make\([\s\S]*\} catch \(e\) \{[\s\S]*host\.notify\(/], ['src/app/platesview.ts', 'gatherViews', /await x\.view\(\)[\s\S]*\} catch \(e\) \{/], ['src/app/holeview.ts', 'build', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/], ['src/app/topview.ts', 'build', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/], ['src/app/fitview.ts', 'build', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  'platesview.ts root.link': { n: 2, inner: [['src/app/platesview.ts', 'openInner', /await make\([\s\S]*\} catch \(e\) \{[\s\S]*host\.notify\(/]] },
  'platesview.ts this.furn?.remember': { n: 2, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'platesview.ts this.toggleFit': { n: 2, inner: [['src/app/platesview.ts', 'makeFit', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'fitview.ts this.run': { n: 4, inner: [['src/app/fitview.ts', 'look', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'fitview.ts this.keep.remember': { n: 2, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'fitview.ts this.doors': { n: 5, inner: [['src/app/fitview.ts', 'doors', /await pace\([\s\S]*\} catch \(e\) \{/]] },
  'fitview.ts this.load': { n: 1, inner: [['src/app/fitview.ts', 'load', /await file\.text\(\)\);\s*\} catch \(e\) \{/]] },
  'fitview.ts this.build': { n: 2, inner: [['src/app/fitview.ts', 'build', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  'fitview.ts this.dxf': { n: 1, inner: [['src/app/fitview.ts', 'dxf', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.said = /]] },
  'proposalview.ts this.add': { n: 1, inner: [['src/app/proposalview.ts', 'add', /await this\.host\.finish\.shoot\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'proposalview.ts this.print': { n: 1, inner: [['src/app/proposalview.ts', 'print', /await this\.pitch\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'resizeview.ts this.measure': { n: 3, inner: [['src/app/resizeview.ts', 'measure', /await this\.furn\.ready\(\)[\s\S]*\} catch \(e\) \{/]] },
  'resizeview.ts this.build': { n: 5, inner: [['src/app/resizeview.ts', 'build', /await this\.host\.make\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed\] = /]] },
  'resizeview.ts this.gather': { n: 1, inner: [['src/app/platesview.ts', 'gatherViews', /await pool\.gather\([\s\S]*\} catch \(e\) \{/]] },
  'resizeview.ts this.buildAll': { n: 1, inner: [['src/app/resizeview.ts', 'buildAll', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/], ['src/app/platesview.ts', 'gatherViews', /await pool\.gather\([\s\S]*\} catch \(e\) \{/]] },
  'resizeview.ts this.load': { n: 1, inner: [['src/app/resizeview.ts', 'load', /await file\.arrayBuffer\(\)[\s\S]*\} catch \(e\) \{/]] },
  'matchview.ts this.find': { n: 3, inner: [['src/app/matchview.ts', 'find', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = true/]] },
  'matchview.ts this.price': { n: 2, inner: [['src/app/matchview.ts', 'price', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*console\.error/]] },
  'matchview.ts this.furn.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'platesview.ts this.job': { n: 5, inner: [['src/app/platesview.ts', 'getFurn', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'poolview.ts this.addMine': { n: 1, inner: [['src/app/poolview.ts', 'addMine', /this\.host\.mine\(\)\.catch\(/]] },
  'poolview.ts this.take': { n: 2, inner: [['src/app/poolview.ts', 'take', /await file\.text\(\)[\s\S]*\} catch \(e\) \{/]] },
  'poolview.ts this.use': { n: 1, inner: [['src/app/keep.ts', 'open', /await this\.print;[\s\S]*\} catch \{/]] },
  'poolview.ts this.add': { n: 1, inner: [['src/app/keep.ts', 'open', /await this\.print;[\s\S]*\} catch \{/]] },
  'poolview.ts this.shop.open': { n: 1, inner: [['src/app/nestview.ts', 'start', /await this\.run[\s\S]*\} catch \(e\) \{/]] },
  'poolview.ts this.print': { n: 1, inner: [['src/app/poolview.ts', 'print', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.bad = /]] },
  'poolview.ts savePool': { n: 1, inner: [['src/app/poolstore.ts', 'savePool', /await \([\s\S]*\} catch \{/]] },
  'installview.ts this.saveDxf': { n: 1, inner: [['src/app/installview.ts', 'saveDxf', /await this\.pictures\([\s\S]*\} catch \(e\) \{[\s\S]*this\.said = /]] },
  // 606차: 포장과 출고의 조각 받기(〃), 다시 모으기(try·catch — 까닭은 묶음의 자리에), 고른 것 적기(가구 나누기의 ready — 거절하지 않는다), 작업장 화면에서 묶음을 받기(〃)
  'platesview.ts this.toggleLoads': { n: 2, inner: [['src/app/platesview.ts', 'getLoads', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'loadview.ts this.run': { n: 3, inner: [['src/app/loadview.ts', 'gather', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = true/]] },
  'loadview.ts this.furn.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'shopview.ts this.getLoads': { n: 1, inner: [['src/app/platesview.ts', 'getLoads', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 605차: 견적서의 조각 받기(〃), 셈하기(try·catch — 까닭은 묶음의 자리에), 만들기(〃 — 까닭은 묶음 안 알림), 그림과 크기(부르는 줄의 catch), 로고(〃), 적어 두기와 점검의 경첩 쪽 적기(가구 나누기의 ready — 거절하지 않는다)
  'platesview.ts this.toggleQuote': { n: 2, inner: [['src/app/platesview.ts', 'getQuote', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'quoteview.ts this.run': { n: 2, inner: [['src/app/quoteview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = FAILED/]] },
  'quoteview.ts this.client': { n: 2, inner: [['src/app/quoteview.ts', 'client', /await this\.paper\([\s\S]*\} catch \(e\) \{[\s\S]*this\.said = /]] },
  'quoteview.ts this.pic': { n: 1, inner: [['src/app/quoteview.ts', 'line', /this\.pic\(r\)\.then\([\s\S]*\}\)\.catch\(/]] },
  'quoteview.ts this.info': { n: 1, inner: [['src/app/quoteview.ts', 'line', /this\.info\(r\)\.then\([\s\S]*\}\)\.catch\(/]] },
  'quoteview.ts this.takeLogo': { n: 1, inner: [['src/app/quoteview.ts', 'takeLogo', /await img\.decode\(\)[\s\S]*\} catch \(e\) \{/]] },
  'quoteview.ts this.furn.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  // 620차: 공정 시간과 납기의 조각 받기(〃), 셈하기(try·catch — 까닭은 답의 자리에), 표 내기(〃 — 묶음 안 알림), 걸린 시간 적기(부르는 줄의 catch), 현장마다의 날의 칸(〃), 적어 두기(가구 나누기의 ready — 거절하지 않는다), 모음 합치기(파일의 기억 읽기 — 거절하지 않는다)
  'platesview.ts this.toggleLead': { n: 2, inner: [['src/app/platesview.ts', 'getLead', /await Promise\.all\(\[import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'platesview.ts furn.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'leadview.ts this.compute': { n: 3, inner: [['src/app/leadview.ts', 'compute', /await this\.solve\([\s\S]*\} catch \(e\) \{[\s\S]*this\.stuck\] = /]] },
  'leadview.ts this.file': { n: 2, inner: [['src/app/leadview.ts', 'file', /await leadXlsx\([\s\S]*\} catch \(e\) \{[\s\S]*this\.said = /]] },
  'leadview.ts this.took': { n: 1, inner: [['src/app/leadview.ts', 'past', /this\.took\(s, now\)\.catch\(/]] },
  'leadview.ts Promise.resolve': { n: 1, inner: [['src/app/leadview.ts', 'render', /Promise\.resolve\(host\.needs\(\)\)\.catch\(/]] },
  'poolview.ts this.merge': { n: 1, inner: [['src/app/keep.ts', 'open', /catch/]] },
  // 618차 +1: 판마다 따로 넣는 무게를 적은 다음 다시 점검한다(run이 안에서 받는다)
  'checkview.ts this.furn.remember': { n: 2, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'checkview.ts this.run': { n: 7, inner: [['src/app/checkview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed, this\.report\] = /]] },
  // 618차 검토: 도는 점검을 기다려 저장한다
  'checkview.ts this.saveCsv': { n: 1, inner: [['src/app/checkview.ts', 'saveCsv', /await this\.settled\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'checkview.ts this.print': { n: 1, inner: [['src/app/checkview.ts', 'print', /await this\.settled\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'stepview.ts this.furn.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'stepview.ts this.print': { n: 2, inner: [['src/app/stepview.ts', 'print', /await this\.page\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'shopview.ts this.open': { n: 2, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'shopview.ts this.stayAwake': { n: 2, inner: [['src/app/shopview.ts', 'stayAwake', /await api\?\.request\('screen'\)[\s\S]*\} catch \{/]] },
  'shopview.ts this.sleep': { n: 3, inner: [['src/app/shopview.ts', 'sleep', /await lock\?\.release\(\)\.catch\(/]] },
  'shopview.ts lock?.release': { n: 1, near: /\.catch\(\(\) => \{\}\)/ },
  // 602차 +2: 나머지 다시 앉히기 · 빈 자리에 앉히기
  'shopview.ts this.seatAll': { n: 4, inner: [['src/app/nestview.ts', 'start', /await this\.run\([\s\S]*\} catch \(e\) \{/]] },
  'shopview.ts this.read': { n: 1, inner: [['src/app/shopview.ts', 'read', /await this\.furn\.takeWork\([\s\S]*\} catch \(e\) \{/]] },
  'goodsview.ts this.ready': { n: 1, inner: [['src/app/goodsview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'furnview.ts this.open': { n: 1, inner: [['src/app/furnview.ts', 'open', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'packview.ts this.furn.ready': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  // 593차: 고친 것 적기(ready는 거절하지 않고, 적는 것은 저장소의 예외를 스스로 받는다)와 지운 것 되돌리기(try·catch — 실패는 묶음의 까닭 줄), 가구를 나눌 때까지 미룬 인쇄와 적기(〃)
  // 597차 +1: 철물에서 뺄 것이 달라져 처음부터 나누기와 지운 뒤의 초점(ready는 거절하지 않는다), 고친 것 적기는 부른 쪽이 기다린다
  'furnview.ts this.ready': { n: 3, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'furnview.ts this.back': { n: 1, inner: [['src/app/furnview.ts', 'back', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  // 619차 이름표의 QR: 조각을 받지 못하면 알리고, 나누지 못하면 그 묶음의 까닭 줄 — QR 없이 뽑힌다. 읽는 자리와 남은 것의 표는 못 하면 그 자리에 까닭을 적는다
  'labelview.ts fetch_': { n: 2, inner: [['src/app/platesview.ts', 'getFurn', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/], ['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'scan.ts this.photo': { n: 1, inner: [['src/app/scan.ts', 'photo', /await createImageBitmap\(file\)[\s\S]*\} catch \{/]] },
  'scan.ts this.camera': { n: 1, inner: [['src/app/scan.ts', 'camera', /await navigator\.mediaDevices\.getUserMedia\([\s\S]*\} catch \(e\) \{/]] },
  'shopview.ts this.openScan': { n: 2, inner: [['src/app/scan.ts', 'camera', /await navigator\.mediaDevices\.getUserMedia\([\s\S]*\} catch \(e\) \{/]] },
  'shopview.ts this.saveList': { n: 3, inner: [['src/app/shopview.ts', 'saveList', /await listXlsx\(x\)[\s\S]*\} catch \(e\) \{/]] },
  // 622차: 칠하기의 조각 받기(〃), 칠할 면 셈하기(try·catch — 까닭은 답의 자리에), 표 내기(〃 — 묶음 안 알림), 적어 두기(가구 나누기의 ready — 거절하지 않는다)
  'platesview.ts this.togglePaint': { n: 2, inner: [['src/app/platesview.ts', 'getPaint', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'paintview.ts this.ready': { n: 1, inner: [['src/app/paintview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = true;/]] },
  'paintview.ts this.file': { n: 2, inner: [['src/app/paintview.ts', 'file', /await paintXlsx\([\s\S]*\} catch \(e\) \{[\s\S]*this\.said = /]] },
  'paintview.ts this.furn.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  // 623차: 문의 경첩과 쇼바의 조각 받기와 철물 구멍의 틀 열기(〃), 셈하기(try·catch — 까닭은 답의 자리에), 적어 두기(가구 나누기의 ready — 거절하지 않는다)
  'platesview.ts this.toggleHinges': { n: 2, inner: [['src/app/platesview.ts', 'getHinges', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'platesview.ts this.openSets': { n: 2, inner: [['src/app/platesview.ts', 'getSets', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'hingeview.ts this.run': { n: 5, inner: [['src/app/hingeview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = true;/]] },
  'hingeview.ts this.furn.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  // 621차: 다시 만들기의 조각 받기(받지 못하면 앱이 알림), 장부와 철물 읽기(try·catch — 새 원판으로 만들 수 있다), 겹쳐 놓인 묶음 찾기(부르는 줄의 catch)
  'shopview.ts this.remake': { n: 1, inner: [['src/app/platesview.ts', 'getRemake', /await Promise\.all\(\[import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'shopview.ts this.remakePicked': { n: 1, inner: [['src/app/platesview.ts', 'getRemake', /await Promise\.all\(\[import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'shopview.ts view.start': { n: 1, inner: [['src/app/remakeview.ts', 'start', /await Promise\.all\([\s\S]*\} catch \(e\) \{[\s\S]*open\.iron = \[\];/]] },
  'furnview.ts this.lap': { n: 1, inner: [['src/app/furnview.ts', 'lap', /await pace\([\s\S]*\.catch\(/]] },
  'labelview.ts wait.then': { n: 1, inner: [['src/app/platesview.ts', 'getFurn', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 594차: 부품 번호를 정하기와 적기(조각을 받지 못하면 알리고, 나누지 못하면 묶음의 까닭 줄 — 번호는 목록의 차례로 남는다)
  // 595차 +1: 고른 부품의 이름표를 펼 때
  'platesview.ts this.wake': { n: 5, inner: [['src/app/platesview.ts', 'getFurn', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/], ['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'platesview.ts this.getFurn': { n: 2, inner: [['src/app/platesview.ts', 'getFurn', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/], ['src/app/furnview.ts', 'adopt', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*console\.error/]] },
  'platesview.ts Promise.resolve': { n: 1, inner: [['src/app/platesview.ts', 'getFurn', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'platesview.ts this.togglePack': { n: 3, inner: [['src/app/platesview.ts', 'togglePack', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'packview.ts this.make': { n: 1, inner: [['src/app/packview.ts', 'make', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'sizeview.ts this.save': { n: 1, inner: [['src/app/sizeview.ts', 'save', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.said = /]] },
  'platesview.ts this.versus.start': { n: 1, inner: [['src/app/versusview.ts', 'start', /await maker\.make\([\s\S]*\} catch \(e\) \{[\s\S]*failed = /]] },
  // 565차: 재단 배치와 그 DXF(셈·쓰기의 try·catch — 실패는 묶음의 상태 줄과 저장한 것 줄)
  // 602차: 기다리는 것은 가구 나누기를 받고 나누는 것이다(거절하지 않는다 — 〃)
  'barview.ts this.submit': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'nestview.ts this.start': { n: 1, inner: [['src/app/nestview.ts', 'start', /await this\.run\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'nestview.ts this.saveDxf': { n: 1, inner: [['src/app/nestview.ts', 'saveDxf', /await this\.run\([\s\S]*\} catch \(e\) \{[\s\S]*this\.done\(/]] },
  // 624차: 라우터 프로그램의 조각 받기(펼친 자리에 까닭과 「다시 시도」), 짓기와 묶어 받기(try·catch — 까닭은 답의 자리와 알림 칸에)
  'nestview.ts fill': { n: 3, inner: [['src/app/nestview.ts', 'routeForm', /await import\('\.\/routeview'\);[\s\S]*\} catch \(e\) \{[\s\S]*라우터 프로그램을 받지 못했습니다/]] },
  'routeview.ts this.run': { n: 1, inner: [['src/app/routeview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = true;/]] },
  'routeview.ts this.saveAll': { n: 1, inner: [['src/app/routeview.ts', 'saveAll', /await buildZip\(list\);[\s\S]*\} catch \(e\) \{[\s\S]*프로그램을 묶지 못했습니다/]] },
  // 625차: 콘센트와 전선 구멍, 서랍과 레일의 조각 받기(〃), 판 찾기와 셈하기 · 짓기(try·catch — 까닭은 답의 자리에), 적어 두기(가구 나누기의 ready — 거절하지 않는다)
  'platesview.ts this.toggleHoles': { n: 2, inner: [['src/app/platesview.ts', 'getHoles', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'platesview.ts this.toggleRails': { n: 2, inner: [['src/app/platesview.ts', 'getRails', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  // 627차: 상판을 나누고 잇기의 조각 받기(〃), 상판 찾기 · 자리 찾기 · 짓기(try·catch — 까닭은 답의 자리에), 적어 두기(가구 나누기의 ready — 거절하지 않는다)
  'platesview.ts this.toggleTops': { n: 2, inner: [['src/app/platesview.ts', 'getTops', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'topview.ts this.run': { n: 3, inner: [['src/app/topview.ts', 'look', /await modelFor\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed\] = /]] },
  'topview.ts this.plan': { n: 3, inner: [['src/app/topview.ts', 'cut', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'topview.ts this.build': { n: 2, inner: [['src/app/topview.ts', 'build', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  'topview.ts this.keep.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  // 626차: 가구마다 확인의 조각 받기(〃), 답 모으기(화면 하나마다 try·catch — 그 갈래를 보지 않은 것으로), 누른 줄로 가기(펴기와 셈은 저마다 안에서 받는다)
  'platesview.ts this.toggleSurvey': { n: 2, inner: [['src/app/platesview.ts', 'getSurvey', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'platesview.ts this.goTo': { n: 1, inner: [['src/app/checkview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{/], ['src/app/hingeview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{/], ['src/app/railview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{/]] },
  'surveyview.ts this.run': { n: 4, inner: [['src/app/surveyview.ts', 'run', /await this\.told\([\s\S]*\} catch \(e\) \{/]] },
  // 631차: 벽에 다는 장의 고정의 조각 받기(〃), 벽 찾기와 셈하기(try·catch — 까닭은 답의 자리에), 적어 두기(가구 나누기의 ready — 거절하지 않는다), DXF 짓기(try·catch — 까닭은 상태 글로), 나머지와 함께 짓기(try·catch — 까닭은 그 묶음에)
  'platesview.ts this.toggleHangs': { n: 2, inner: [['src/app/platesview.ts', 'getHangs', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'hangview.ts this.run': { n: 6, inner: [['src/app/hangview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = true;/]] },
  'hangview.ts this.editKept': { n: 7, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'hangview.ts this.keep.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'hangview.ts this.dxf': { n: 1, inner: [['src/app/hangview.ts', 'dxf', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*DXF를 만들지 못했습니다/]] },
  'resizeview.ts this.openAll': { n: 1, inner: [['src/app/resizeview.ts', 'openAll', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  // 632차: 조명 · 구멍 · 상판 · 벽의 run과 plan은 마지막에 시작한 셈을 적어 두고 look · cut을 부른다(그 안에서 받는다)
  // 632차: 가구 속의 조명의 조각 받기(〃), 셈하기(try·catch — 까닭은 답의 자리에), 적어 두기(가구 나누기의 ready — 거절하지 않는다), 홈과 구멍을 낸 가구 짓기(try·catch — 까닭은 그 묶음에)
  'platesview.ts this.toggleLights': { n: 2, inner: [['src/app/platesview.ts', 'getLights', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'lightview.ts this.run': { n: 8, inner: [['src/app/lightview.ts', 'look', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = \[FAILED\];/]] },
  'lightview.ts this.keep.remember': { n: 2, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'lightview.ts this.editKept': { n: 12, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'lightview.ts this.build': { n: 2, inner: [['src/app/lightview.ts', 'build', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  // 634차: 이어진 장의 폭 나누기의 조각 받기(〃), 줄 읽기(try·catch — 까닭은 답의 자리에), 적어 두기(가구 나누기의 ready — 거절하지 않는다), 지어 보기와 짓기(makeNow의 try·catch — 까닭은 그 묶음에. 모음에 더하기는 gatherViews가 받는다)
  'platesview.ts this.toggleLineup': { n: 2, inner: [['src/app/platesview.ts', 'getLineup', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'rowview.ts this.run': { n: 5, inner: [['src/app/rowview.ts', 'look', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = \[FAILED\];/]] },
  'rowview.ts this.editItem': { n: 5, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'rowview.ts this.edit': { n: 12, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'rowview.ts this.tryOut': { n: 1, inner: [['src/app/rowview.ts', 'makeNow', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  'rowview.ts this.build': { n: 2, inner: [['src/app/rowview.ts', 'makeNow', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/], ['src/app/platesview.ts', 'gatherViews', /await pool\.gather\([\s\S]*\} catch \(e\) \{/]] },
  // 636차: 앞판의 줄과 틈 맞추기의 조각 받기(〃), 앞판 읽기(try·catch — 까닭은 답의 자리에), 적어 두기(가구 나누기의 ready — 거절하지 않는다), 지어 보기와 짓기(makeNow의 try·catch — 까닭은 그 묶음에. 모음에 더하기는 gatherViews가 받는다)
  'platesview.ts this.toggleFacing': { n: 2, inner: [['src/app/platesview.ts', 'getFacing', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'frontview.ts this.run': { n: 5, inner: [['src/app/frontview.ts', 'look', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = \[FAILED\];/]] },
  'frontview.ts this.edit': { n: 8, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'frontview.ts this.tryOut': { n: 1, inner: [['src/app/frontview.ts', 'makeNow', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  'frontview.ts this.build': { n: 2, inner: [['src/app/frontview.ts', 'makeNow', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/], ['src/app/platesview.ts', 'gatherViews', /await pool\.gather\([\s\S]*\} catch \(e\) \{/]] },
  // 637차: 짠 문의 홈과 장부의 조각 받기(〃), 문 읽기(try·catch — 까닭은 답의 자리에), 적어 두기(가구 나누기의 ready — 거절하지 않는다), 지어 보기와 짓기(makeNow의 try·catch — 까닭은 그 묶음에. 모음에 더하기는 gatherViews가 받는다)
  // 638차: 장 안의 선반 · 서랍 · 칸막이의 조각 받기(〃), 장 읽기(try·catch — 까닭은 답의 자리에), 적어 두기(가구 나누기의 ready — 거절하지 않는다), 가구 고르기(적어 두기 뒤 읽기), 지어 보기와 짓기(〃)
  'platesview.ts this.toggleInside': { n: 2, inner: [['src/app/platesview.ts', 'getInside', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'insideview.ts this.run': { n: 5, inner: [['src/app/insideview.ts', 'look', /await this\.host\.make\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = \[FAILED\];/]] },
  // 639차: 서랍의 줄을 고치기 +1(〃)
  // 640차: 문을 서랍으로 · 되돌리기 +2(〃), 레일을 철물로 세기(try·catch — 까닭은 답의 자리에)
  'insideview.ts this.adopt': { n: 1, inner: [['src/app/insideview.ts', 'adopt', /try \{[\s\S]*await goods\?\.adopt\(own\)[\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'insideview.ts this.edit': { n: 8, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'insideview.ts this.pickUnit': { n: 1, inner: [['src/app/insideview.ts', 'look', /\} catch \(e\) \{[\s\S]*this\.failed = \[FAILED\];/]] },
  'insideview.ts this.tryOut': { n: 1, inner: [['src/app/insideview.ts', 'makeNow', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  'insideview.ts this.build': { n: 2, inner: [['src/app/insideview.ts', 'makeNow', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/], ['src/app/platesview.ts', 'gatherViews', /await pool\.gather\([\s\S]*\} catch \(e\) \{/]] },
  'platesview.ts this.toggleDoors': { n: 2, inner: [['src/app/platesview.ts', 'getDoors', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'doorview.ts this.run': { n: 5, inner: [['src/app/doorview.ts', 'look', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = \[FAILED\];/]] },
  'doorview.ts this.edit': { n: 4, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'doorview.ts this.tryOut': { n: 1, inner: [['src/app/doorview.ts', 'makeNow', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  'doorview.ts this.build': { n: 2, inner: [['src/app/doorview.ts', 'makeNow', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/], ['src/app/platesview.ts', 'gatherViews', /await pool\.gather\([\s\S]*\} catch \(e\) \{/]] },
  // 635차: SketchUp으로 되돌리기의 조각 받기(〃), 파일 만들기(try·catch — 까닭은 그 묶음에)
  'platesview.ts this.toggleBack': { n: 3, inner: [['src/app/platesview.ts', 'toggleBack', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'backview.ts this.make': { n: 1, inner: [['src/app/backview.ts', 'make', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  // 633차: 위에서 놓는 인덕션과 개수대의 조각 받기(〃), 셈하기(try·catch — 까닭은 답의 자리에), 적어 두기(가구 나누기의 ready — 거절하지 않는다), 구멍을 낸 가구 짓기(try·catch — 까닭은 그 묶음에)
  'platesview.ts this.toggleDrops': { n: 2, inner: [['src/app/platesview.ts', 'getDrops', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'dropview.ts this.run': { n: 9, inner: [['src/app/dropview.ts', 'look', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = \[FAILED\];/]] },
  'dropview.ts this.keep.remember': { n: 2, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'dropview.ts this.editKept': { n: 5, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'dropview.ts this.build': { n: 2, inner: [['src/app/dropview.ts', 'build', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  // 630차: 가전이 들어갈 자리의 조각 받기(〃), 칸 찾기와 놓아 보기(try·catch — 까닭은 답의 자리에), 적어 두기(가구 나누기의 ready — 거절하지 않는다), 표 읽기(try·catch — 까닭은 상태 글로), 3D에서 고른 둘레(셈만 — 던지지 않는다)
  'platesview.ts this.toggleNiches': { n: 2, inner: [['src/app/platesview.ts', 'getNiches', /await import\([\s\S]*\} catch \(e\) \{[\s\S]*host\.failed\(/]] },
  'nicheview.ts this.run': { n: 6, inner: [['src/app/nicheview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = true;/]] },
  'nicheview.ts this.editKept': { n: 5, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'nicheview.ts this.load': { n: 1, inner: [['src/app/nicheview.ts', 'load', /await file\.arrayBuffer\(\)[\s\S]*\} catch \(e\) \{[\s\S]*파일을 읽지 못했습니다/]] },
  'nicheview.ts this.pick': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'holeview.ts this.run': { n: 4, inner: [['src/app/holeview.ts', 'look', /await modelFor\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'holeview.ts this.build': { n: 2, inner: [['src/app/holeview.ts', 'build', /await this\.host\.make\([\s\S]*\} catch \(e\) \{/]] },
  'holeview.ts this.keep.remember': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  'railview.ts this.run': { n: 5, inner: [['src/app/railview.ts', 'run', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = true;/]] },
  'railview.ts this.furn.remember': { n: 2, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  // 612차: 켜는 차례의 합(셈하지 못하면 합을 비우고 콘솔에 — 원판마다의 차례는 따로 나온다), 치수 도면에서 고른 앞(가구 나누기는 거절하지 않는다)
  'nestview.ts this.sawTotal': { n: 2, inner: [['src/app/nestview.ts', 'sawTotal', /await pace\([^\n]*\)\.catch\(\(e: unknown\) => console\.error\(e\)\);/]] },
  'sizeview.ts this.furn.ready': { n: 1, inner: [['src/app/furnview.ts', 'start', /await pace\([\s\S]*\} catch \(e\) \{[\s\S]*this\.failed = /]] },
  // P10 파일 지문(풀기만)
  'app.ts res.print?.then': { n: 1, near: /then\(letGo, letGo\)/ },
  // P11 복사(클립보드 API·숨긴 글 칸 둘 다 try — 실패 false). 유입 ④-1: 정보 탭 「링크 복사」(copyLink) +1
  'app.ts copyText': { n: 2, inner: [['src/app/clipboard.ts', 'copyText']] },
  // 유입 ④-1: 「주소로 열기」 창에서 고른 주소 받기 — 주소는 공용 규칙이 푼 절대 주소라 첫 줄 new URL이 던지지 않고, 받기·열기는 openUrl의 try·openBlob의 try
  'app.ts this.openUrl': { n: 1, inner: [['src/app/app.ts', 'openUrl'], OPEN_BLOB] },
  // P12 카메라 옮기기
  'app.ts v.flyTo': { n: 1, core: '코어 viewer.ts flyTo·goto — Promise.resolve·풀기만(거절 없음)' },
  // P15 전체 화면(알림 없음 — 259차 판정, 원문 없음)
  'app.ts document.exitFullscreen?.': { n: 1, near: CATCH_NONE },
  'app.ts document.documentElement.requestFullscreen?.': { n: 1, near: CATCH_NONE },
  // P16 그림 저장·공유·인쇄 버튼(run의 try·catch·finally)
  'exporter.ts run': { n: 1, inner: [['src/app/exporter.ts', 'run', /\} catch \(e\) \{[\s\S]*\} finally \{/]] },
  // 559차 3D 파일 저장·공유 버튼(만들기·공유의 try·catch — 실패는 알림, 닫은 창이면 버림)
  'exportmesh.ts run': { n: 2, inner: [['src/app/exportmesh.ts', 'run', /maker\.make\([\s\S]*\} catch \(e\) \{[\s\S]*navigator\.share\([\s\S]*\} catch \(e\) \{/]] },
  // P17 속성 사전 칸 조각
  'infotab.ts loadAttrView': { n: 1, near: /\.then\(put, fail\)/ },
  // P28 주소 인자 열기·P2 설치 앱 파일·P30 서비스 워커·P27 번역층. 485차 +1: 열린 설치 앱에 링크로 온 주소(launchTargets — 같은 launch의 거절 받는 꼴)
  'main.ts app.launch': { n: 2, inner: [['src/app/app.ts', 'openSample'], ['src/app/app.ts', 'openUrl'], OPEN_BLOB, ['src/app/recent.ts', 'take'], ['src/app/recent.ts', 'sweepShared'], ['src/app/recent.ts', 'open']] },
  // 312차: 설치 앱 파일 열기도 openFirst(여럿이면 첫 파일을 연 뒤 안내 — 거절은 openFile과 같은 길)
  'main.ts app.openFirst': { n: 1, inner: [['src/app/app.ts', 'openFirst', /await this\.openFile\(f\)/], OPEN_BLOB, KEEP_RECENT] },
  'main.ts registerServiceWorker': { n: 1, inner: [['node_modules/opencad-site-kit/pwa/client.ts', 'registerServiceWorker']], core: 'site-kit — 등록 실패를 null로(셈 밖)' },
  'main.ts installLocalization': { n: 1, inner: [['src/app/i18n.ts', 'installLocalization', /\.then\(\(\) => \{ active = language; \}, \(e: unknown\) => \{ fail\(language, e\)/]] },
  // P20 파일 지문(두 갈래)·P21 동기(boolean)
  'measure.ts Promise.resolve': { n: 1, near: /\(\) => undefined,/ },
  'measure.ts this.selectAllGuides': { n: 1, sync: ['src/app/measure.ts', 'selectAllGuides'] },
  // P22·P23 색 바꾼 무늬 주기·쥔 바이트 다시 주기(Blob 읽기 try, 코어는 풀지 못하면 false)
  'release.ts this.apply': { n: 2, inner: [['src/app/release.ts', 'apply']], core: '코어 setTexture — 풀지 못하면 false(거절 없음)' },
  'release.ts Promise.all': { n: 1, inner: [['src/app/release.ts', 'giveRaw']], core: '코어 restoreTexture — 풀지 못하면 false(거절 없음)' },
};

/** `void 부름(` 자리(주석 줄 빼고): 파일 · 부름 → 글 안 자리들 */
function voidSites(): Map<string, { file: string; at: number[] }> {
  const out = new Map<string, { file: string; at: number[] }>();
  for (const f of readdirSync(join(ROOT, 'src/app')).filter((x) => x.endsWith('.ts')).sort()) {
    const src = read(`src/app/${f}`);
    let off = 0;
    for (const line of src.split('\n')) {
      const t = line.trim();
      if (!t.startsWith('//') && !t.startsWith('*')) {
        const re = /(?:^|[^\w$.])void ([A-Za-z_$][\w$.?]*)\(/g;
        for (let m = re.exec(line); m; m = re.exec(line)) {
          const key = `${f} ${m[1]}`;
          const e = out.get(key) ?? { file: f, at: [] };
          e.at.push(off + m.index + m[0].indexOf('void'));
          out.set(key, e);
        }
      }
      off += line.length + 1;
    }
  }
  return out;
}

/** 자리에서 문장 끝까지(괄호 깊이 0의 `,`·`;`·`)`, 또는 깊이 0의 줄 끝 — 다음 줄이 `.`으로 이어지면 계속). 따옴표 글·// 주석은 건너뛴다 */
function statementAt(src: string, at: number): string {
  let depth = 0;
  let i = at;
  for (; i < src.length; i++) {
    const c = src[i]!;
    if (c === '/' && src[i + 1] === '/') {
      i = src.indexOf('\n', i) - 1;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++;
      continue;
    }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      if (--depth < 0) break;
    } else if (depth === 0 && (c === ',' || c === ';')) break;
    else if (depth === 0 && c === '\n' && !/^\s*\./.test(src.slice(i + 1, i + 200))) break;
  }
  return src.slice(at, i);
}

/** 함수·메서드·const 화살표 본문(선언 줄부터 같은 들여쓰기의 닫는 } 까지) */
function bodyOf(path: string, name: string): string {
  const src = read(path);
  // 형 선언 줄(인터페이스 — `clear(): Promise<void>;`)은 본문이 아니다
  const re = new RegExp(`^( *)(?:export )?(?:(?:private|static|public) )*(?:async )?(?:function )?${name.replace(/\$/g, '\\$')}\\((?![^\\n]*;\\s*$)|^( *)const ${name} = async `, 'm');
  const m = re.exec(src);
  if (!m) return '';
  const indent = m[1] ?? m[2] ?? '';
  const rest = src.slice(m.index);
  const end = rest.indexOf(`\n${indent}}`);
  return end < 0 ? '' : rest.slice(0, end + indent.length + 2);
}

// ───────────────────────── 해석 워커 흉내(같은 스레드 — reopen287·workerfail256 꼴) ─────────────────────────

let parser: FakeWorker | null = null;
/** 다음 열기 요청에서 해석 워커가 응답 없이 죽는다(메모리 부족 등 — 화면 Worker의 error 사건) */
let crashNext = false;
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = parser;
    if (w) realTimeout(() => w.deliver(data), 0);
  },
};
class FakeWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    // 풀기·지문 워커는 만들지 못한다(해석 워커 모듈이 같은 스레드에서 푼다, 작은 예제라 지문은 해석 워커가 보낸다)
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    parser = this;
  }
  postMessage(data: unknown): void {
    if (this.dead) return;
    if ((data as { type?: string } | null)?.type === 'open' && crashNext) {
      crashNext = false;
      realTimeout(() => {
        if (!this.dead) this.onerror?.({ message: '', preventDefault: () => undefined } as unknown as Event);
      }, 0);
      return;
    }
    realTimeout(() => {
      if (!this.dead) void scope.onmessage?.({ data } as MessageEvent);
    }, 0);
  }
  deliver(data: unknown): void {
    if (!this.dead) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (parser === this) parser = null;
  }
}

// ───────────────────────── 그림 틀·기다림 ─────────────────────────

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
/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번). 서지 않으면 false */
async function until(ok: () => boolean): Promise<boolean> {
  try {
    await vi.waitFor(
      () => {
        frame();
        if (!ok()) throw new Error('아직');
      },
      { timeout: 5_000, interval: 5 },
    );
    return true;
  } catch {
    return false;
  }
}
/** 조용해질 때까지: 그림 틀을 돌리며 DOM이 매크로 작업 네 차례 잇달아 바뀌지 않을 때까지, 마감 5초(reopen287 꼴) */
async function quiet(): Promise<void> {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let calm = 0, end = Date.now() + 5_000; calm < 4 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => realTimeout(r, 0));
      frame();
      calm = changed ? 0 : calm + 1;
    }
  } finally {
    watch.disconnect();
  }
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: ({ dispose(): void; toBlob(type?: string): Promise<Blob | null> } & Record<string, unknown>) | null;
  measureTool: { dispose(): void; fileTicket: number } | null;
  busy: boolean;
  panel: { doc: SkpDoc | null };
  recent: RecentStore;
  recentList: HTMLElement;
  recentCard: HTMLElement;
  els: { busy: HTMLElement; notice: HTMLElement; sceneTabs: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  openUrl(url: string): Promise<void>;
  refreshRecent(): Promise<void>;
  savePng(): void;
  toggleFullscreen(): void;
  closeNotice(): void;
  loadFailed(name: string, retry: () => unknown, error: unknown, key?: string): void;
}
const SAMPLE = sampleSkpBytes();
const undo: (() => void)[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let a: Inner;
let dispose: (() => void) | null = null;

/** 반쯤 바뀌면 안 되는 것: 문서·패널 문서·측정 도구 안내 차례(openFile)·장면 탭·제목·주소·최근 줄 수 */
interface Look {
  doc: SkpDoc | null;
  panelDoc: SkpDoc | null;
  ticket: number;
  tabs: string;
  title: string;
  url: string;
  recent: number;
}
const look = (): Look => ({
  doc: a.doc,
  panelDoc: a.panel.doc,
  ticket: a.measureTool?.fileTicket ?? -1,
  tabs: a.els.sceneTabs.textContent ?? '',
  title: document.title,
  url: location.href,
  recent: a.recentList.children.length,
});
const disabledNow = (): Element[] => [...document.querySelectorAll('button:disabled, input:disabled')];
const noticeTitle = (): string => (a.els.notice.hidden ? '' : (a.els.notice.querySelector('.notice-text b')?.textContent ?? ''));
const noticeText = (): string => (a.els.notice.hidden ? '' : (a.els.notice.textContent ?? ''));

/**
 * 거절 한 꼴: 알림을 닫고 act를 부른 뒤 — want.title이면 그 오류 알림이 뜰 때까지, 아니면 조용해질 때까지 — 기다려
 * (가) 알림 글 (나) 덮개·바쁨·aria-busy·새로 막힌 버튼 (다) 문서·패널·안내 차례·장면 탭·제목·주소·최근 줄 수(want.same이면) 잡히지 않은 거부를 bad에 적는다
 */
async function rejectCase(label: string, act: () => unknown, want: { title?: RegExp; text?: RegExp; same: boolean }, bad: string[]): Promise<void> {
  a.closeNotice();
  await quiet();
  const before = look();
  const blocked = new Set(disabledNow());
  const errs = uncaught.length;
  // 부른 약속이 끝날 때까지 그림 틀을 돌린다(열기는 화면에 올리기 전에 그림 틀 한 번을 기다린다)
  let settled = false;
  const going = Promise.resolve()
    .then(act)
    .catch((e: unknown) => void bad.push(`${label}: (가) 부른 약속이 거절됨 — ${String(e)}`))
    .finally(() => (settled = true));
  if (want.title && !(await until(() => !a.els.notice.hidden && a.els.notice.className === 'notice error'))) bad.push(`${label}: (가) 오류 알림이 뜨지 않음(알림 「${noticeText()}」)`);
  if (!(await until(() => settled))) bad.push(`${label}: 부른 약속이 끝나지 않음`);
  await going;
  await quiet();
  if (want.title && !want.title.test(noticeTitle())) bad.push(`${label}: (가) 알림 제목 「${noticeTitle()}」 — ${want.title}여야 함`);
  if (want.text && !want.text.test(noticeText())) bad.push(`${label}: (가) 알림 글 「${noticeText()}」 — ${want.text}`);
  if (!want.title && noticeTitle()) bad.push(`${label}: 알림이 뜨지 않아야 함(설계 — 조용히) — 「${noticeTitle()}」`);
  if (!a.els.busy.hidden || a.busy) bad.push(`${label}: (나) 여는 중 덮개가 남음`);
  const busyEls = document.querySelectorAll('[aria-busy="true"]').length;
  if (busyEls) bad.push(`${label}: (나) aria-busy 남음 ${busyEls}`);
  // 552차: 새 문서의 패널은 칸을 새로 그린다 — 앞 문서에서도 같은 이름으로 막혀 있던 체크 칸(그 모형에 없는 것)은 새로 막힌 것이 아니다
  const off = new Set([...blocked].flatMap((b) => (b instanceof HTMLInputElement ? [b.getAttribute('aria-label')] : [])));
  const stuck = disabledNow().filter((b) => !blocked.has(b) && !(b instanceof HTMLInputElement && off.has(b.getAttribute('aria-label'))));
  if (stuck.length) bad.push(`${label}: (나) 새로 막힌 버튼 ${stuck.map((b) => b.textContent?.trim() || b.getAttribute('aria-label')).join('·')}`);
  if (want.same) {
    const after = look();
    for (const k of Object.keys(before) as (keyof Look)[]) if (before[k] !== after[k]) bad.push(`${label}: (다) ${k}이(가) 바뀜 — 반쯤 바뀐 상태`);
  }
  for (const u of uncaught.slice(errs)) bad.push(`${label}: 잡히지 않음 — ${u}`);
}

beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — reopen287이 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
  // 해석 워커 모듈: 맨 위에서 self를 쥐므로 불러오는 동안만 self를 흉내 칸으로
  const selfDesc = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
  try {
    await import('../../src/worker/parse.worker');
  } finally {
    if (selfDesc) Object.defineProperty(globalThis, 'self', selfDesc);
    else Reflect.deleteProperty(globalThis, 'self');
  }
  expect(typeof scope.onmessage).toBe('function');
  vi.stubGlobal('Worker', FakeWorker);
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
  const u = URL as unknown as Record<string, unknown>;
  const savedUrl = [u.createObjectURL, u.revokeObjectURL];
  let n = 0;
  u.createObjectURL = (): string => `blob:r289/${++n}`;
  u.revokeObjectURL = (): void => {};
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = savedUrl));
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
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  dispose = await installLocalization(root, (...x) => a.loadFailed(...x));
  expect(await a.ensureViewer()).toBe(true);
  expect(await until(() => !!a.measureTool)).toBe(true);
  await quiet();
});
afterAll(() => {
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  frames.clear();
  vi.restoreAllMocks();
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
});

describe('289차: 거절될 수 있는 약속은 모두 받고, 거절되면 알리며 덮개·바쁨이 풀리고 반쯤 바뀌지 않는다', { timeout: 30_000 }, () => {
  it('정적: src/app의 `void` 자리마다 거절을 받는 꼴이 표와 같다(새 자리는 판정한 뒤 표에) · 전역 unhandledrejection·error 듣개 0(289차 판단 — 콘솔만)', () => {
    const bad: string[] = [];
    const sites = voidSites();
    for (const [key, s] of sites) {
      const how = VOID_SITES[key];
      if (!how) {
        bad.push(`표 밖 새 자리: ${key} ×${s.at.length} — 거절될 수 있는 약속이면 받는 갈래를 달고(있는 알림 원문으로), 아니면 근거와 함께 표에`);
        continue;
      }
      if (s.at.length !== how.n) bad.push(`${key}: 자리 ${s.at.length} — 표 ${how.n}`);
      const src = read(`src/app/${s.file}`);
      if (how.near) for (const at of s.at) if (!how.near.test(statementAt(src, at))) bad.push(`${key}: 그 자리 문장에 거절 받는 갈래(${how.near}) 없음 — 「${statementAt(src, at).replace(/\s+/g, ' ').slice(0, 120)}」`);
      for (const [path, fn, re] of how.inner ?? []) {
        const body = bodyOf(path, fn);
        if (!body) bad.push(`${key}: ${path} ${fn} 본문을 찾지 못함`);
        else if (!(re ?? /catch/).test(body)) bad.push(`${key}: ${path} ${fn}이(가) 안에서 다 잡지 않음(${re ?? /catch/})`);
      }
      if (how.sync && !new RegExp(`^ *${how.sync[1]}\\(\\): boolean \\{`, 'm').test(read(how.sync[0]))) bad.push(`${key}: ${how.sync[1]}이(가) 동기 함수가 아님`);
      if (!how.near && !how.inner && !how.sync && !how.core) bad.push(`${key}: 받는 꼴 없음`);
    }
    for (const key of Object.keys(VOID_SITES)) if (!sites.has(key)) bad.push(`표에만 있는 자리(지웠으면 표에서도): ${key}`);
    // (라) 전역 처리: 289차 판단 「콘솔만」(progress G1) — 더하면 이 판단과 듣개 표(listeners254·reopen287)를 함께 다시
    const globals = /window\.addEventListener\('(?:error|unhandledrejection)'|onunhandledrejection|window\.onerror|self\.onerror/;
    for (const f of readdirSync(join(ROOT, 'src/app')).filter((x) => x.endsWith('.ts')))
      read(`src/app/${f}`)
        .split('\n')
        .forEach((l, i) => {
          if (globals.test(l)) bad.push(`src/app/${f}:${i + 1} 전역 오류 듣개(289차 판단 콘솔만) — ${l.trim()}`);
        });
    // 셈이 뜻이 있으려면: 표 자리 합 = 찾은 자리 합(35 — progress 표 A 셈)
    const total = [...sites.values()].reduce((s, x) => s + x.at.length, 0);
    expect(bad, `어긴 것:\n${bad.join('\n')}`).toEqual([]);
    expect(total).toBe(Object.values(VOID_SITES).reduce((s, x) => s + x.n, 0));
  });

  it('실제 앱: 문서 하나를 연 뒤 해석 워커 오류·죽음, 주소 받기 거절·404, 최근 문서 IndexedDB 거절, 코어 toBlob 거절, 전체 화면 거절 — 알림·덮개·aria-busy·disabled·반쯤 바뀜·잡히지 않음 0', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    // 앞 문서(작은 예제)를 연다 — 아래 실패는 모두 이 문서를 그대로 두어야 한다
    const opening = a.openFile(new File([SAMPLE as BlobPart], 'model.skp'));
    expect(await until(() => !!a.doc && a.els.busy.hidden === true)).toBe(true);
    await opening;
    await quiet();
    const first = a.doc;
    expect(first?.name).toBe('model.skp');

    // P4 파일 읽기·해석 워커 오류 답(깨진 파일 — 해석 워커가 같은 id로 오류를 답한다)
    await rejectCase('깨진 파일 열기(해석 워커 오류 답)', () => a.openFile(new File([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]) as BlobPart], 'broken.skp')), { title: /"broken\.skp" 파일을 열지 못했습니다/, same: true }, bad);
    // P4 해석 워커가 응답 없이 죽음(메모리 부족 — Worker error 사건)
    crashNext = true;
    await rejectCase('해석 워커 죽음', () => a.openFile(new File([SAMPLE as BlobPart], 'crash.skp')), { title: /"crash\.skp" 파일을 열지 못했습니다/, text: /해석 워커가 멈췄습니다/, same: true }, bad);
    // P29 주소 파일 받기(?open=) — 망 끊김(fetch 거절)·HTTP 404
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await rejectCase('주소 받기 거절(망 끊김)', () => a.openUrl('/models/remote.skp'), { title: /"remote\.skp" 파일을 받지 못했습니다/, text: /Failed to fetch/, same: true }, bad);
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, status: 404, blob: () => Promise.resolve(new Blob()) }));
    await rejectCase('주소 받기 404', () => a.openUrl('/models/missing.skp'), { title: /"missing\.skp" 파일을 받지 못했습니다/, text: /HTTP 404/, same: true }, bad);

    // P3·P5·P6 최근 문서: IndexedDB가 목록 읽기만 되고 바이트 읽기·시각 고치기·지우기·저장은 거절(저장 공간 막힘·다른 탭이 판을 올림)
    const entry: RecentEntry = { id: 'old.skp:10', name: 'old.skp', size: 10, time: Date.now() - 60_000 };
    const refuse = (what: string) => (): Promise<never> => Promise.reject(new DOMException(`${what} 거절`, 'UnknownError'));
    const backend: RecentBackend = {
      entries: () => Promise.resolve([{ ...entry }]),
      put: refuse('put'),
      touch: refuse('touch'),
      data: refuse('data'),
      dataKeys: refuse('dataKeys'),
      remove: refuse('remove'),
      clear: refuse('clear'),
    };
    a.recent = new RecentStore(backend);
    await a.refreshRecent();
    expect(a.recentList.querySelectorAll('.recent-open')).toHaveLength(1);
    await rejectCase('최근 문서 다시 열기(바이트 읽기 거절)', () => a.recentList.querySelector<HTMLButtonElement>('.recent-open')!.click(), { title: /"old\.skp" 파일을 찾지 못했습니다/, same: true }, bad);
    // 지우기·모두 지우기 거절: 못 지우면 그대로(258차 판정 — 알림 없음, 목록은 저장소 그대로 다시 그림)
    await rejectCase('최근 문서 한 줄 지우기 거절', () => a.recentList.querySelector<HTMLButtonElement>('.recent-del')!.click(), { same: true }, bad);
    await rejectCase('최근 문서 모두 지우기 거절', () => a.recentCard.querySelector<HTMLButtonElement>('.recent-clear')!.click(), { same: true }, bad);
    // 저장 거절(두 번 — Blob·바이트): 열기는 되고 최근 목록은 그대로, 알림 없음(조용히 — 258차)
    await rejectCase('연 파일 최근 문서 저장 거절', () => a.openFile(new File([SAMPLE as BlobPart], 'kept.skp')), { same: false }, bad);
    if (a.doc === first || a.doc?.name !== 'kept.skp') bad.push(`저장 거절 뒤 열기: 문서 ${a.doc?.name} — kept.skp여야 함`);
    if (a.recentList.children.length !== 1) bad.push(`저장 거절 뒤 최근 줄 ${a.recentList.children.length} — 저장소 그대로 1`);

    // P16 그림 저장: 코어 toBlob 거절(문맥 잃음·캔버스 한도) — 알림, 버튼이 풀려 다시 누를 수 있음
    a.savePng();
    if (!(await until(() => !!document.querySelector('.export-dialog')))) bad.push('그림 저장 상자가 열리지 않음');
    // 그림 풀기(jsdom에는 없다 — 브라우저에는 있다): 없으면 부름 앞에서 ReferenceError로 끝나 코어 toBlob까지 닿지 않는다. 앞 열기 뒤에 두고 파일 끝에 되돌린다
    const g = globalThis as { createImageBitmap?: unknown };
    const hadBitmap = Object.getOwnPropertyDescriptor(g, 'createImageBitmap');
    g.createImageBitmap = (): Promise<{ width: number; height: number; close(): void }> => Promise.resolve({ width: 1, height: 1, close() {} });
    undo.push(() => (hadBitmap ? Object.defineProperty(g, 'createImageBitmap', hadBitmap) : Reflect.deleteProperty(g, 'createImageBitmap')));
    const shot = vi.spyOn(a.viewer!, 'toBlob').mockRejectedValue(new Error('3D 보기 문맥이 없어 그림을 만들 수 없습니다'));
    const png = (): HTMLButtonElement | undefined => [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')].find((b) => (b.textContent ?? '').includes('PNG 저장'));
    for (const round of [1, 2]) {
      await rejectCase(`그림 저장 코어 toBlob 거절 ${round}번째`, () => png()?.click(), { title: /그림을 저장하지 못했습니다/, text: /문맥이 없어/, same: true }, bad);
      if (!png() || png()!.disabled) bad.push(`그림 저장 ${round}번째 뒤 PNG 저장 버튼이 없거나 막힘`);
    }
    if (shot.mock.calls.length !== 2) bad.push(`코어 toBlob 부름 ${shot.mock.calls.length} — 두 번 눌러 2여야 함(거절시킨 약속까지 닿음)`);
    shot.mockRestore();
    a.savePng();
    if (document.querySelector('.export-dialog')) bad.push('그림 저장 상자를 닫지 못함');

    // P15 전체 화면 거절(iOS·권한): 잡히지 않은 거부 없이 조용히(259차 판정 — 사전에 원문 없음)
    Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: () => Promise.reject(new TypeError('Permissions check failed')) });
    try {
      await rejectCase('전체 화면 거절', () => a.toggleFullscreen(), { same: true }, bad);
    } finally {
      Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
    }

    expect(bad, `어긴 것:\n${bad.join('\n')}`).toEqual([]);
    expect(frameErrors).toEqual([]);
    expect(uncaught.slice(errs)).toEqual([]);
  });
});
