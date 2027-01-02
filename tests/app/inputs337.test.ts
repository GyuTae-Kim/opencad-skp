// @vitest-environment jsdom
/**
 * 337차 (A): 입력 칸 꼴 감사(WCAG 1.3.5 입력 목적 식별 — AA: 사용자 자신에 관한 정보 칸이 있으면 알맞은 autocomplete; 나머지 꼴은 쓰기 편함·운동 장애 판단 거리,
 * NC 323차와 같은 주제). 손 떨림·한 손 사용자는 휴대폰에서 칸에 맞지 않는 자판, 칸을 덮는 자동 완성 목록, 이름·찾기 글을 바꾸는 자동 대문자·자동 고침을 다시 고치느라 힘이 든다.
 * (가) 칸 표(SITES — 앱이 만드는 칸 자리 15, 소스 글 조각으로 고정 · 셈 밖: 코어 안·site-kit 안 칸 0)
 * (나) 1.3.5 — 사용자 정보 칸 0: 글을 치는 칸은 측정값 칸·구성 찾기 칸 둘이고 autocomplete는 off나 없음뿐
 * (다) 숫자 칸 — number 칸 0, 측정값 칸은 133차 글 자판(inputmode 없음 — 앞 −·경사 1:6의 :·단위 글자를 받는다)
 * (라) 측정·찾기 칸 — 자동 고침 끔(autocorrect off — spellcheck=false는 iOS에서 밑줄만 끈다), 측정값 칸 자동 대문자 끔(찾기 칸은 대소문자를 가리지 않아 둠 — 285차)
 * (마) 브라우저 자동 완성 — 글 칸은 autocomplete off·name 없음, 측정값 칸 form은 action 없음 · (바) Enter 자판 글 — 측정값 칸 완료, 찾기 칸은 type=search(찾기)
 * 고친 것: 측정값 칸·구성 찾기 칸 autocorrect off(속성 2). 판정 표: .runtime/r337/inputs-table.md. 실제 앱(help336 꼴 — 가짜 WebGL2·그림 틀). 파일 끝에 시계·가짜를 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';
import { copyText } from '../../src/app/clipboard';

const ROOT = resolve(__dirname, '../..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

type Verdict = '고침' | '지킴' | '자판 없음';
/** (가) 칸 표: [열쇠, 칸, 파일, 소스 조각, 받는 값, 판정] */
const SITES: [key: string, field: string, file: string, snippet: string, value: string, verdict: Verdict][] = [
  ['vcb', '측정값 칸(길이·각도)', 'src/app/vcb.ts', "autocorrect: 'off',\n      spellcheck: 'false',\n      'aria-describedby': `${id}-msg`,", '길이·각도(앞 −·1:6·단위 글자)', '고침'],
  ['search', '구성 찾기 칸', 'src/app/infotab.ts', "autocorrect: 'off',\n    spellcheck: 'false',\n  });", '그룹·컴포넌트·정의·태그 이름', '고침'],
  ['attr', '속성 전체 값(읽기만)', 'src/app/attrview.ts', "h('textarea', { class: 'attr-full', readonly: true, rows: 8, spellcheck: 'false'", '읽기만', '지킴'],
  ['copy', '복사용 숨긴 칸(화면 밖 임시)', 'src/app/clipboard.ts', "ta.setAttribute('readonly', '');", '읽기만', '지킴'],
  ['sec-range', '단면 위치 막대', 'src/app/app.ts', "h('input', { class: 'sec-range', type: 'range'", '막대', '자판 없음'],
  ['fov-range', '시야각 막대', 'src/app/app.ts', "h('input', { class: 'fov-range', type: 'range'", '막대', '자판 없음'],
  ['file', '파일 칸(숨김)', 'src/app/app.ts', "h('input', { type: 'file', hidden: true", '파일', '자판 없음'],
  ['export-size', '그림 저장 · 크기', 'src/app/exporter.ts', "h('input', { type: 'radio', name: 'export-size' })", '고르기', '자판 없음'],
  ['export-check', '그림 저장 · 체크 둘', 'src/app/exporter.ts', "const input = h('input', { type: 'checkbox' });", '켬/끔', '자판 없음'],
  // 559차: 3D 파일 저장 창
  ['mesh-radio', '3D 파일 저장 · 형식·담을 것', 'src/app/exportmesh.ts', "h('input', { type: 'radio', name })", '고르기', '자판 없음'],
  ['mesh-edges', '3D 파일 저장 · 모서리 선', 'src/app/exportmesh.ts', "const edgeBox = h('input', { type: 'checkbox' });", '켬/끔', '자판 없음'],
  // 560차
  ['mesh-cut', '3D 파일 저장 · 단면으로 자른 모양', 'src/app/exportmesh.ts', "const cutBox = h('input', { type: 'checkbox' });", '켬/끔', '자판 없음'],
  // 563차
  ['mesh-guess', '3D 파일 저장 · 원처럼 그려진 다각형', 'src/app/exportmesh.ts', "const guessBox = h('input', { type: 'checkbox' });", '켬/끔', '자판 없음'],
  ['plates-scope', '판 부품 탭 · 담을 것', 'src/app/platesview.ts', "h('input', { type: 'radio', name: 'plates-scope' })", '고르기', '자판 없음'],
  ['plates-guess', '판 부품 탭 · 원처럼 그려진 다각형', 'src/app/platesview.ts', "h('input', { type: 'checkbox' });", '켬/끔', '자판 없음'],
  // 565차
  ['nest-size', '재단 배치 · 원판 길이·폭·톱날 폭·가장자리 여유', 'src/app/nestview.ts', "autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go'", '길이(단위를 붙여 칠 수 있고 분수도 됨)', '지킴'],
  ['nest-turn', '재단 배치 · 90° 돌려도 됨', 'src/app/nestview.ts', "const turn = h('input', { type: 'checkbox' });", '켬/끔', '자판 없음'],
  // 574차
  ['bar-size', '각재 자르기 · 원재 길이·톱날 폭·가진 토막의 길이와 개수', 'src/app/barview.ts', "'data-bar': id, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go'", '길이(단위를 붙여 칠 수 있고 분수도 됨)', '지킴'],
  ['recut-check', '다시 자를 부품만 앉히기 · 고를 갈래', 'src/app/recut.ts', "h('input', { type: 'checkbox', 'data-recut': kind });", '켬/끔', '자판 없음'],
  ['edge-check', '옆면 재질과 엣지 · 엣지로 셀 재질', 'src/app/edgeview.ts', "h('input', { type: 'checkbox', 'data-edge': i });", '켬/끔', '자판 없음'],
  // 583차
  ['edge-whole', '옆면 재질과 엣지 · 변의 일부에만 있는 엣지를 「그 변 모두」로', 'src/app/edgeview.ts', "h('input', { type: 'checkbox', 'data-whole': k });", '켬/끔', '자판 없음'],
  // 575차
  ['edge-thick', '옆면 재질과 엣지 · 테이프 두께', 'src/app/edgeview.ts', "'data-thick': i, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done'", '길이(단위를 붙여 칠 수 있고 분수도 됨)', '지킴'],
  // 571차
  ['label-size', '이름표 인쇄 · 비울 칸·칸 수·너비·높이·사이', 'src/app/labelview.ts', "'data-label': f, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go'", '정수와 길이(단위를 붙여 칠 수 있고 분수도 됨)', '지킴'],
  // 588차
  ['label-unit', '이름표 인쇄 · 가구 번호와 이름 넣기', 'src/app/labelview.ts', "h('input', { type: 'checkbox', 'data-label': 'unit' });", '켬/끔', '자판 없음'],
  ['draw-rows', '가공 도면 인쇄 · 부품 번호', 'src/app/drawview.ts', "'data-draw': 'rows', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go'", '번호들(「1, 3~5」 — 쉼표와 물결이 있어 글 자판)', '지킴'],
  ['draw-worked', '가공 도면 인쇄 · 가공이 있는 부품만', 'src/app/drawview.ts', "h('input', { type: 'checkbox', 'data-draw': 'worked' });", '켬/끔', '자판 없음'],
  // 589차
  ['apart-numbers', '조립 그림 · 부품 번호 보이기', 'src/app/apartview.ts', "h('input', { type: 'checkbox', 'data-apart': 'numbers' });", '켬/끔', '자판 없음'],
  ['apart-range', '조립 그림 · 떨어뜨리기 막대', 'src/app/apartview.ts', "h('input', { type: 'range', class: 'apart-range'", '막대', '자판 없음'],
  // 590차
  ['apart-each', '조립 그림 · 같은 부품은 몇째인지까지', 'src/app/apartview.ts', "h('input', { type: 'checkbox', 'data-apart': 'each' });", '켬/끔', '자판 없음'],
  ['size-hidden', '치수 도면 · 가려진 선도 파선으로', 'src/app/sizeview.ts', "h('input', { type: 'checkbox', 'data-size': 'hidden' });", '켬/끔', '자판 없음'],
  ['size-align', '치수 도면 · 돌려 놓인 가구를 바로 놓고 그리기', 'src/app/sizeview.ts', "h('input', { type: 'checkbox', 'data-size': 'align' });", '켬/끔', '자판 없음'],
  // 591차
  ['pack-item', '작업 묶음 · 넣을 것', 'src/app/packview.ts', "h('input', { type: 'checkbox', 'data-pack': key });", '켬/끔', '자판 없음'],
  ['pack-worked', '작업 묶음 · 가공이 있는 부품만', 'src/app/packview.ts', "h('input', { type: 'checkbox', 'data-pack': 'worked' });", '켬/끔', '자판 없음'],
  // 592차
  ['pack-split', '작업 묶음 · 가구마다 나눠 넣기', 'src/app/packview.ts', "h('input', { type: 'checkbox', 'data-pack': 'split' });", '켬/끔', '자판 없음'],
  ['pack-units', '작업 묶음 · 넣을 가구 번호', 'src/app/packview.ts', "'data-pack': 'units', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done'", '번호들(「1, 3~5」 — 쉼표와 물결이 있어 글 자판)', '지킴'],
  ['furn-no', '가구 나누기 · 가구 번호', 'src/app/furnview.ts', "h('input', { type: 'text', inputmode: 'numeric', class: 'nest-input furn-no', 'data-furn': k, autocomplete: 'off', enterkeyhint: 'done', maxlength: 4,", '1~9999의 정수 하나나 비움(숫자 자판)', '지킴'],
  // 595차
  ['recut-made', '새로 자를 부품만 앉히기 · 이미 자른 개수', 'src/app/recut.ts', "h('input', { type: 'text', inputmode: 'numeric', class: 'nest-input', 'data-made': no, autocomplete: 'off', enterkeyhint: 'done', maxlength: 6 });", '0 이상의 정수 하나(숫자 자판)', '지킴'],
  ['spare-check', '남은 토막부터 쓰기 · 재료로 쓸 남은 부품', 'src/app/spares.ts', "h('input', { type: 'checkbox', 'data-spare': key });", '켬/끔', '자판 없음'],
  // 596차
  ['goods-check', '철물 목록 · 셀 종류', 'src/app/goodsview.ts', "h('input', { type: 'checkbox', 'data-k': i, 'data-key': k.key, 'data-what': 'on', 'aria-label': '철물로 셈', 'aria-describedby': `goods-${i}` });", '켬/끔', '자판 없음'],
  // 597차
  ['goods-prop', '철물 목록 · 소품이라 부품 목록에서도 빼기', 'src/app/goodsview.ts', "h('input', { type: 'checkbox', 'data-k': i, 'data-key': k.key, 'data-what': 'prop', 'aria-describedby': `goods-${i}` });", '켬/끔', '자판 없음'],
  ['goods-bare', '철물 목록 · 조각을 부품 목록에서 빼기', 'src/app/goodsview.ts', "const bare = h('input', { type: 'checkbox' });", '켬/끔', '자판 없음'],
  // 598차
  ['cost-input', '재료비 셈 · 값과 그 밖의 비용의 이름 · 금액', 'src/app/costview.ts', "h('input', { type: 'text', class: 'nest-input', 'data-cost': id, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next', ...attrs });", '돈(천 단위 구분은 세 자리씩일 때만 — 값의 칸은 소수점이 있는 숫자 자판, 빼는 값이 있는 그 밖의 비용은 글 자판)', '지킴'],
  // 599차
  ['order-text', '재단 의뢰표 · 서식의 이름과 머리 글, 적을 글, 재질의 이름', 'src/app/orderview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-order': id, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',", '글(업체의 표에 그대로 적을 것 — 첫 글자를 바꾸거나 고치지 않는다)', '지킴'],
  ['order-head', '재단 의뢰표 · 첫 줄에 머리 글 넣기', 'src/app/orderview.ts', "const bare = h('input', { type: 'checkbox', 'data-order': 'bare' });", '켬/끔', '자판 없음'],
  // 600차
  ['sample-two', '업체 견본 · 머리 글이 두 줄', 'src/app/ordersample.ts', "const two = h('input', { type: 'checkbox', 'data-order': 'sample-two' });", '켬/끔', '자판 없음'],
  ['sheet-text', '도면 한 벌 · 건명과 작성자, 도면 이름, 축척', 'src/app/sheetsview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-sheet': id, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',", '글(표제란에 그대로 적을 것)과 「1:25」 꼴(쌍점이 있어 숫자 자판을 쓰지 않는다)', '지킴'],
  ['sheet-on', '도면 한 벌 · 넣을 장면', 'src/app/sheetsview.ts', "const on = h('input', { type: 'checkbox', 'data-sheet': `on-${i}` });", '켬/끔', '자판 없음'],
  ['sheet-index', '도면 한 벌 · 첫 쪽에 도면 목록 넣기', 'src/app/sheetsview.ts', "const front = h('input', { type: 'checkbox', 'data-sheet': 'index' });", '켬/끔', '자판 없음'],
  // 601차
  ['shop-no', '작업장 화면 · 이름표의 번호', 'src/app/shopview.ts', "const input = h('input', { type: 'text', inputmode: 'numeric', class: 'shop-input', id: 'shop-no', autocomplete: 'off', enterkeyhint: 'search', maxlength: 60 });", '정수(이름표의 번호 — 숫자 자판. 붙여 넣은 이름표의 글도 받는다)', '지킴'],
  // 604차
  ['check-value', '만들기 전 점검 · 한계와 문을 여는 각, 쓰는 두께, 처짐과 넘어짐에 쓸 값(618차)', 'src/app/checkview.ts', "h('input', { class: 'nest-input', type: 'text', inputmode: k === 'sizes' ? 'text' : 'decimal', autocomplete: 'off', 'data-check-field': k, value: kept.typed[k] });", '소수(길이와 각 — 숫자 자판), 쓰는 두께는 쉼표로 나눈 글', '지킴'],
  ['check-on', '만들기 전 점검 · 볼 것', 'src/app/checkview.ts', "const el = h('input', { type: 'checkbox', 'data-check-on': k });", '켬/끔', '자판 없음'],
  // 606차
  ['load-text', '포장과 출고 · 무게와 크기의 한계, 재질의 밀도', 'src/app/loadview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-load': id, inputmode: 'decimal', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '40',", '소수(천 단위 구분까지). 크기에는 단위를 붙일 수 있다', '지킴'],
  // 607차
  ['load-site', '포장과 출고 · 현장이나 고객의 이름', 'src/app/loadview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-load': 'site', 'data-i18n-keep': 'placeholder',", '글', '자판 없음'],
  // 608차
  ['put-door', '설치도 · 드나드는 문의 폭과 높이', 'src/app/installview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-put': id, inputmode: 'decimal', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '40',", '소수(천 단위 구분까지)와 단위', '지킴'],
  // 609차
  ['pool-site', '여러 현장 · 현장의 이름', 'src/app/poolview.ts', "const name = h('input', { type: 'text', class: 'nest-input', 'data-pool': `site-${job.id}`, maxlength: '80',", '글', '자판 없음'],
  ['pool-sets', '여러 현장 · 벌 수', 'src/app/poolview.ts', "const sets = h('input', { type: 'text', inputmode: 'numeric', class: 'nest-input', 'data-pool': `sets-${job.id}`, maxlength: '3',", '정수(벌 수 — 숫자 자판)', '지킴'],
  ['pool-rush', '여러 현장 · 급함', 'src/app/poolview.ts', "const rush = h('input', { type: 'checkbox', 'data-pool': `rush-${job.id}` });", '켬/끔', '자판 없음'],
  ['pool-price', '여러 현장 · 원판 한 장 값', 'src/app/poolview.ts', "const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-pool': `price-${i}`,", '소수(값 — 소수 자판)', '지킴'],
  // 610차
  ['stock-field', '가진 재료와 발주 · 이름과 사는 곳, 단위와 값, 세어 본 수', 'src/app/stockview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-stock': id, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '200', ...attrs,", '글이나 소수(값과 길이는 소수 자판, 봉의 개수는 숫자 자판)', '지킴'],
  ['stock-plain', '가진 재료와 발주 · 산 수와 들고난 수', 'src/app/stockview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-stock': id, autocomplete: 'off', ...attrs,", '정수나 소수(숫자 자판)', '지킴'],
  ['stock-hold', '가진 재료와 발주 · 몫으로 잡기', 'src/app/stockview.ts', "const mine = h('input', { type: 'checkbox', 'data-stock': 'hold' });", '켬/끔', '자판 없음'],
  ['stock-due', '가진 재료와 발주 · 받을 날', 'src/app/stockview.ts', "const due = h('input', { type: 'date', class: 'nest-input', 'data-stock': 'due',", '날짜(브라우저의 달력)', '자판 없음'],
  ['stock-priced', '가진 재료와 발주 · 값도 적기', 'src/app/stockview.ts', "const priced = h('input', { type: 'checkbox', 'data-stock': 'priced' });", '켬/끔', '자판 없음'],
  ['stock-add', '가진 재료와 발주 · 더할 재료의 이름과 크기, 가진 것', 'src/app/stockview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-stock': `add-${id}`,", '글, 단위를 붙일 수 있는 길이', '지킴'],
  ['stock-off', '가진 재료와 발주 · 더할 재료가 남은 토막인지', 'src/app/stockview.ts', "const off = h('input', { type: 'checkbox', 'data-stock': 'add-off' });", '켬/끔', '자판 없음'],
  // 613차
  ['nest-rests', '원판에 앉히기 · 굳은 원판의 남는 토막부터 쓰기와 토막마다', 'src/app/nestview.ts', "const x = h('input', { type: 'checkbox', class: cls });", '켬/끔', '자판 없음'],
  ['sets-check', '철물 구멍의 틀 · 좌우가 따로 있음 · 늘어선 줄', 'src/app/setsview.ts', "const x = h('input', { type: 'checkbox', 'data-sets': key });", '켬/끔', '자판 없음'],
  ['sets-name', '철물 구멍의 틀 · 이름', 'src/app/setsview.ts', "const name = h('input', { type: 'text', class: 'nest-input', 'data-sets': `name-${id}`,", '글', '지킴'],
  ['sets-hole', '철물 구멍의 틀 · 구멍마다의 지름 · 깊이 · 자리', 'src/app/setsview.ts', "const el = h('input', { type: 'text', class: 'nest-input', 'data-sets': key,", '길이(단위를 붙이고 분수와 음수도 됨 — 글 자판)', '지킴'],
  // 614차
  ['resize-text', '크기를 바꾼 가구 · 새 크기와 칸의 너비, 집마다의 표', 'src/app/resizeview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-size': key,", '길이(단위를 붙이고 분수도 됨 — 글 자판), 벌 수는 자연수(inputmode numeric)', '지킴'],
  ['resize-ghost', '크기를 바꾼 가구 · 새 모양을 겹쳐 보기', 'src/app/resizeview.ts', "const check = h('input', { type: 'checkbox', 'data-size': 'ghost' });", '켬/끔', '자판 없음'],
  // 615차
  ['resize-snap', '크기를 바꾼 가구 · 얹은 선반을 가까운 구멍에', 'src/app/resizeview.ts', "const x = h('input', { type: 'checkbox', 'data-size':", '켬/끔', '자판 없음'],
  ['finish-name', '마감 바꿔 보기 · 안의 이름', 'src/app/finishview.ts', "const name = h('input', { type: 'text', class: 'nest-input', 'data-finish': 'name',", '글(제안서에 그대로 적을 것)', '지킴'],
  ['finish-paint', '마감 바꿔 보기 · 파일에 없는 재질의 이름', 'src/app/finishview.ts', "const name = h('input', { type: 'text', class: 'nest-input', 'data-finish': 'paint-name',", '글(재질의 이름)', '지킴'],
  ['finish-color', '마감 바꿔 보기 · 새 재질의 색', 'src/app/finishview.ts', "const color = h('input', { type: 'color',", '색(브라우저의 고르기)', '자판 없음'],
  ['finish-tint', '마감 바꿔 보기 · 적어 둔 재질의 색', 'src/app/finishview.ts', "const tint = h('input', { type: 'color',", '색(〃)', '자판 없음'],
  ['finish-price', '마감 바꿔 보기 · 값을 넣지 않은 재료의 값', 'src/app/finishview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-finish': key,", '소수(천 단위 구분까지 — 숫자 자판)', '지킴'],
  ['finish-amount', '마감 바꿔 보기 · 안에서 고객이 낼 금액', 'src/app/finishview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-finish': 'amount',", '소수(〃)', '지킴'],
  ['pitch-title', '제안서 · 제목', 'src/app/proposalview.ts', "const title = h('input', { type: 'text', class: 'nest-input', 'data-finish': 'pitch-title',", '글(종이에 그대로 적을 것)', '지킴'],
  ['pitch-note', '제안서 · 소개 글', 'src/app/proposalview.ts', "const note = h('textarea', {", '여러 줄 글', '지킴'],
  ['pitch-check', '제안서 · 넣을 안과 넣을 것', 'src/app/proposalview.ts', "const x = h('input', { type: 'checkbox', 'data-finish': key });", '켬/끔', '자판 없음'],
  ['pitch-label', '제안서 · 고객이 볼 재질의 이름', 'src/app/proposalview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-finish': `pitch-label-", '글(종이에 그대로 적을 것)', '지킴'],
  // 616차
  ['finish-pic', '마감 바꿔 보기 · 넣은 그림이 덮는 크기', 'src/app/finishview.ts', "const el = h('input', { type: 'text', class: 'nest-input', inputmode: 'decimal', 'data-finish': key,", '길이(소수까지 — 숫자 자판)', '지킴'],
  ['fit-length', '현장 벽에 맞추기 · 잰 길이와 규칙', 'src/app/fitview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-fit': key,", '길이(소수까지 — 숫자 자판, 음수를 받는 칸은 글 자판)', '지킴'],
  ['fit-name', '현장 벽에 맞추기 · 잰 벽의 이름', 'src/app/fitview.ts', "const name = h('input', { type: 'text', class: 'nest-input', 'data-fit': 'name',", '글(종이에 그대로 적을 것)', '지킴'],
  ['fit-take', '현장 벽에 맞추기 · 더할 필러', 'src/app/fitview.ts', "const x = h('input', { type: 'checkbox', 'data-fit': dash('take', k) });", '켬/끔', '자판 없음'],
  // 617차
  ['run-length', '우리 장으로 벽 채우기 · 길이', 'src/app/runview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-run': key, autocomplete: 'off', autocapitalize: 'off',", '길이(소수까지 — 숫자 자판)', '지킴'],
  ['run-name', '우리 장으로 벽 채우기 · 장의 이름', 'src/app/runview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-run': key, maxlength: String(NAME),", '글(이름 그대로)', '지킴'],
  ['run-on', '우리 장으로 벽 채우기 · 더할 판', 'src/app/runview.ts', "const x = h('input', { type: 'checkbox', 'data-run': `on-${k}` });", '켬/끔', '자판 없음'],
  ['run-way', '우리 장으로 벽 채우기 · 나누는 법', 'src/app/runview.ts', "const x = h('input', { type: 'radio', name: `run-${key}`,", '하나 고르기', '자판 없음'],
  // 618차
  ['check-mat', '만들기 전 점검 · 재질마다의 탄성 계수와 밀도', 'src/app/checkview.ts', "h('input', { class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-mat': `${part}-${mark}`,", '소수(숫자 자판)', '지킴'],
  ['check-shelf', '만들기 전 점검 · 판마다 따로 넣는 무게', 'src/app/checkview.ts', "h('input', { class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-shelf': x.k,", '소수(숫자 자판)', '지킴'],
  ['run-flip', '우리 장으로 벽 채우기 · 좌우 뒤집기', 'src/app/runview.ts', "const el = h('input', { type: 'checkbox', 'data-run': `${at}-${i}-flip`,", '켬/끔', '자판 없음'],
  // 619차
  ['check-heap', '만들기 전 점검 · 판마다 한 자리에 몰린 무게', 'src/app/checkview.ts', "h('input', { class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-heap': x.k,", '소수(숫자 자판)', '지킴'],
  ['check-spot', '만들기 전 점검 · 몰린 무게의 자리', 'src/app/checkview.ts', "h('input', { class: 'nest-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-check-spot': x.k,", '소수(숫자 자판)', '지킴'],
  ['label-qr', '이름표 인쇄 · QR 넣기', 'src/app/labelview.ts', "const qr = h('input', { type: 'checkbox', 'data-label': 'qr' });", '켬/끔', '자판 없음'],
  ['stage-name', '작업장 · 더할 단계의 이름', 'src/app/shopview.ts', "const name = h('input', { type: 'text', class: 'nest-input', 'data-stage': 'name', maxlength: STAGE_NAME,", '글', '자판 없음'],
  ['stage-edge', '작업장 · 더할 단계의 「엣지를 고른 부품만」', 'src/app/shopview.ts', "const edge = h('input', { type: 'checkbox', 'data-stage': 'edge' });", '켬/끔', '자판 없음'],
  // 612차
  ['saw-limit', '원판을 켜는 차례 · 조기대의 가장 먼 자리 · 가장 긴 켜기 · 겹쳐 켤 장수', 'src/app/nestview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-saw': key, inputmode: key === 'stack' ? 'numeric' : 'text',", '길이(단위를 붙이고 분수도 됨 — 글 자판)와 장수(정수 — 수 자판)', '지킴'],
  ['saw-check', '원판을 켜는 차례 · 남는 토막도 걷기 · 차례 적기', 'src/app/nestview.ts', "const x = h('input', { type: 'checkbox', 'data-saw': key });", '켬/끔', '자판 없음'],
  // 611차
  ['match-gap', '무늬 잇기 · 한 줄로 세울 때의 문짝 사이', 'src/app/matchview.ts', "const gap = h('input', { type: 'text', class: 'nest-input', inputmode: 'decimal', 'data-match': `gap-${k}`,", '소수(길이 — 소수 자판)', '지킴'],
  ['match-add', '무늬 잇기 · 더할 부품 번호', 'src/app/matchview.ts', "const add = h('input', { type: 'text', class: 'nest-input', 'data-match': `add-${k}`,", '부품 번호(「5 (2/3)」까지 — 글 자판)', '지킴'],
  ['load-check', '포장과 출고 · 가구마다 달리, 따로 쌀 것', 'src/app/loadview.ts', "const x = h('input', { type: 'checkbox', 'data-load': id });", '켬/끔', '자판 없음'],
  // 605차
  ['quote-text', '견적서 · 이름과 재질, 값과 시간과 비율, 받는 사람과 업체', 'src/app/quoteview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-quote': id, 'data-i18n-keep': 'placeholder', placeholder: mixText(empty) || null, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '200', ...attrs });", '글(종이에 그대로 적을 것), 값 · 시간 · 비율은 소수(천 단위 구분까지 — 숫자 자판). 더하는 줄의 값은 앞에 -나 뒤에 %를 붙이므로 글 자판', '지킴'],
  ['quote-area', '견적서 · 업체의 연락처와 조건', 'src/app/quoteview.ts', "const x = h('textarea', { class: 'nest-input', 'data-quote': id, rows: 3, maxlength: '4000', spellcheck: 'false' });", '여러 줄 글', '지킴'],
  ['quote-on', '견적서 · 견적에 넣을 가구', 'src/app/quoteview.ts', "const on = h('input', { type: 'checkbox', 'data-quote': `on-${i}` });", '켬/끔', '자판 없음'],
  ['quote-date', '견적서 · 날짜', 'src/app/quoteview.ts', "const day = h('input', { type: 'date', class: 'nest-input', 'data-quote': 'date', value: kept.date });", '날짜(브라우저의 달력)', '자판 없음'],
  ['quote-tell', '견적서 · 달라진 것을 견적서에도 적기', 'src/app/quoteview.ts', "const tell = h('input', { type: 'checkbox', 'data-quote': 'tell' });", '켬/끔', '자판 없음'],
  // 620차
  ['quote-ready', '견적서 · 다 되는 날도 적기', 'src/app/quoteview.ts', "const ready = h('input', { type: 'checkbox', 'data-quote': 'ready' });", '켬/끔', '자판 없음'],
  ['lead-number', '공정 시간과 납기 · 시간과 자리와 사람의 수', 'src/app/leadview.ts', "const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-lead': key,", '수(소수까지 — 숫자 자판)', '지킴'],
  ['lead-date', '공정 시간과 납기 · 약속한 날과 시작하는 날', 'src/app/leadview.ts', "const x = h('input', { type: 'date', class: 'nest-input', 'data-lead': key,", '날짜(브라우저의 달력)', '자판 없음'],
  ['lead-on', '공정 시간과 납기 · 하는 공정', 'src/app/leadview.ts', "const on = h('input', { type: 'checkbox', 'data-lead': `on-${s}` });", '켬/끔', '자판 없음'],
  ['lead-off', '공정 시간과 납기 · 날짜마다 다른 시간', 'src/app/leadview.ts', "const x = h('input', { type: 'date', class: 'nest-input', 'data-lead': `off-${i}-${k}`,", '날짜(브라우저의 달력)', '자판 없음'],
  ['lead-learn', '공정 시간과 납기 · 걸린 만큼 늘리기', 'src/app/leadview.ts', "const on = h('input', { type: 'checkbox', 'data-lead': 'learn' });", '켬/끔', '자판 없음'],
  ['lead-open', '공정 시간과 납기 · 일을 시작하는 시각', 'src/app/leadview.ts', "const open = h('input', { type: 'time', class: 'nest-input', 'data-lead': 'open',", '시각(브라우저의 시계)', '자판 없음'],
  // 622차
  ['lead-added-name', '공정 시간과 납기 · 끼울 공정의 이름', 'src/app/leadview.ts', "const named = h('input', { type: 'text', class: 'nest-input', 'data-lead': `${r.id}-name`,", '글(공정의 이름)', '자판 없음'],
  ['lead-added-tick', '공정 시간과 납기 · 이 공정을 함과 고른 부품만', 'src/app/leadview.ts', "h('input', { type: 'checkbox', 'data-lead': `${r.id}-${key}` })", '켬/끔', '자판 없음'],
  ['paint-tick', '칠하기 · 재질과 면', 'src/app/paintview.ts', "const x = h('input', { type: 'checkbox', 'data-paint': key });", '켬/끔', '자판 없음'],
  ['paint-number', '칠하기 · 도료의 수와 늘어놓을 자리', 'src/app/paintview.ts', "const x = h('input', { type: 'text', inputmode: whole ? 'numeric' : 'decimal', class: 'nest-input', 'data-paint': key,", '수(횟수는 정수, 나머지는 소수까지 — 숫자 자판)', '지킴'],
  ['paint-name', '칠하기 · 도료의 이름', 'src/app/paintview.ts', "const name = h('input', { type: 'text', class: 'nest-input', 'data-paint': `name-${k}`,", '글(도료의 이름)', '자판 없음'],
  // 623차
  ['hinge-number', '문의 경첩과 쇼바 · 표의 수와 무게, 자리의 한계', 'src/app/hingeview.ts', "const x = h('input', { type: 'text', inputmode: whole ? 'numeric' : 'decimal', class: 'nest-input', 'data-hinge': key,", '수(개수는 정수, 나머지는 소수까지 — 숫자 자판)', '지킴'],
  ['hinge-paste', '문의 경첩과 쇼바 · 붙여넣을 표', 'src/app/hingeview.ts', "const area = h('textarea', { class: 'nest-input', rows: '3', 'data-hinge': `${id}-paste`,", '여러 줄 글', '지킴'],
  ['hinge-stay', '문의 경첩과 쇼바 · 쇼바의 이름', 'src/app/hingeview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-hinge': `stay-${k}-name`,", '글(제품의 이름)', '자판 없음'],
  ['hinge-twice', '문의 경첩과 쇼바 · 손잡이의 무게를 두 번 세기', 'src/app/hingeview.ts', "const two = h('input', { type: 'checkbox', 'data-hinge': 'twice' });", '켬/끔', '자판 없음'],
  // 624차
  ['route-cell', '라우터 프로그램 · 공구의 값, 잰 두께, 높이와 깊이, 다리와 겹의 크기', 'src/app/routeview.ts', "const x = h('input', { type: 'text', inputmode: kind === 'count' ? 'numeric' : kind === 'long' ? 'text' : 'decimal', class: 'nest-input', 'data-route': key,", '길이(단위를 붙이고 분수도 됨 — 글 자판), 이송과 회전수(소수), 수(정수)', '지킴'],
  ['route-check', '라우터 프로그램 · % 적기 · 짧은 곧은 줄로 적기', 'src/app/routeview.ts', "const x = h('input', { type: 'checkbox', 'data-route': key });", '켬/끔', '자판 없음'],
  // 625차
  ['hole-long', '콘센트와 전선 구멍 · 크기와 자리', 'src/app/holeview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-hole': key,", '길이(소수, 인치는 분수도 됨)', '지킴'],
  ['hole-all', '콘센트와 전선 구멍 · 같은 판 모두에', 'src/app/holeview.ts', "const all = h('input', { type: 'checkbox', 'data-hole': key('all'),", '켬/끔', '자판 없음'],
  ['rail-number', '서랍과 레일 · 표의 수, 봐주는 폭과 처짐, 밀도와 무게', 'src/app/railview.ts', "const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-rail': key,", '수(소수)', '지킴'],
  ['rail-name', '서랍과 레일 · 레일의 이름', 'src/app/railview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-rail': `row-${k}-name`,", '글(제품의 이름)', '자판 없음'],
  ['rail-gross', '서랍과 레일 · 제 무게도 들어 있음', 'src/app/railview.ts', "const heavy = h('input', { type: 'checkbox', 'data-rail': 'gross' });", '켬/끔', '자판 없음'],
  ['rail-paste', '서랍과 레일 · 붙여넣을 표', 'src/app/railview.ts', "const area = h('textarea', { class: 'nest-input', rows: '3', 'data-rail': 'paste',", '여러 줄 글', '지킴'],
  // 626차
  ['survey-each', '가구마다 확인 · 인쇄에 낱낱의 말도 넣기', 'src/app/surveyview.ts', "const each = h('input', { type: 'checkbox', 'data-survey-each': '' });", '켬/끔', '자판 없음'],
  // 627차
  ['top-long', '상판을 나누고 잇기 · 원판과 이음의 한도, 이음의 자리', 'src/app/topview.ts', "const x = h('input', { type: 'text', class: 'nest-input', 'data-top': key,", '길이(소수, 인치는 분수도 됨)와 무게(소수)', '지킴'],
  ['top-on', '상판을 나누고 잇기 · 이 상판을 나눔', 'src/app/topview.ts', "const on = h('input', { type: 'checkbox', 'data-top': `${n}-on`,", '켬/끔', '자판 없음'],
  ['goods-wood', '철물 목록 · 철물이 아니라 나무 조각', 'src/app/goodsview.ts', "h('input', { type: 'checkbox', 'data-k': i, 'data-key': k.key, 'data-what': 'wood', 'aria-describedby': `goods-${i}` });", '켬/끔', '자판 없음'],
  // 631차
  ['hang-number', '벽에 다는 장의 고정 · 견디는 무게와 힘, 간격과 거리, 여유, 속의 무게', 'src/app/hangview.ts', "const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-hang': key,", '수(소수)', '지킴'],
  ['hang-name', '벽에 다는 장의 고정 · 고정의 이름', 'src/app/hangview.ts', "const name = h('input', { type: 'text', class: 'nest-input', 'data-hang': `${id}-name`,", '글(제품의 이름)', '자판 없음'],
  ['hang-studs', '벽에 다는 장의 고정 · 각재의 자리들', 'src/app/hangview.ts', "const at = h('input', { type: 'text', class: 'nest-input', 'data-hang': `wall-${k}-at`,", '수를 쉼표로 이은 글(수만의 자판에는 쉼표와 빈칸이 없다)', '자판 없음'],
  ['hang-tie', '벽에 다는 장의 고정 · 나란히 닿은 장을 묶어 달기', 'src/app/hangview.ts', "const tie = h('input', { type: 'checkbox', 'data-hang': 'tie' });", '켬/끔', '자판 없음'],
  ['hang-on', '벽에 다는 장의 고정 · 거는 장인가', 'src/app/hangview.ts', "const on = h('input', { type: 'checkbox', 'data-hang': `unit-${no}-on`,", '켬/끔', '자판 없음'],
  // 632차
  ['light-number', '가구 속의 조명 · 크기와 용량, 전압, 여유, 자리', 'src/app/lightview.ts', "const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-light': key,", '수(소수)', '지킴'],
  ['light-check', '가구 속의 조명 · 파 넣기 · 같은 판 모두 · 뚫고 나감 · 토막마다 달기 · 돌려 놓기', 'src/app/lightview.ts', "const x = h('input', { type: 'checkbox', 'data-light': key });", '켬/끔', '자판 없음'],
  ['light-name', '가구 속의 조명 · 프로파일과 띠, 안정기의 이름', 'src/app/lightview.ts', "const name = h('input', { type: 'text', class: 'nest-input', 'data-light': `${id}-name`,", '글(제품의 이름)', '자판 없음'],
  // 633차
  ['drop-number', '위에서 놓는 인덕션과 개수대 · 크기와 띄울 거리, 자리', 'src/app/dropview.ts', "const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-drop': key,", '수(소수)', '지킴'],
  ['drop-name', '위에서 놓는 인덕션과 개수대 · 기구의 이름', 'src/app/dropview.ts', "const name = h('input', { type: 'text', class: 'nest-input', 'data-drop': `${id}-name`,", '글(제품의 이름)', '자판 없음'],
  ['drop-check', '위에서 놓는 인덕션과 개수대 · 가로대와 윗판을 파내기', 'src/app/dropview.ts', "const dig = h('input', { type: 'checkbox', 'data-drop': 'notch' });", '켬/끔', '자판 없음'],
  // 634차
  ['row-number', '이어진 장의 폭 나누기 · 새 폭과 가장 좁은 · 넓은 폭, 줄의 새 길이', 'src/app/rowview.ts', "const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-lineup': key,", '수(소수)', '지킴'],
  ['row-check', '이어진 장의 폭 나누기 · 남는 것을 나눔, 다른 줄도 함께, 철물을 새 길이로, 그 자리에 둔다', 'src/app/rowview.ts', "const x = h('input', { type: 'checkbox', 'data-lineup': key,", '켬/끔', '자판 없음'],
  // 635차
  ['back-scope', 'SketchUp으로 되돌리기 · 모두나 달라진 가구만', 'src/app/backview.ts', "const x = h('input', { type: 'radio', name: 'back-scope',", '고르기', '자판 없음'],
  ['back-plain', 'SketchUp으로 되돌리기 · 이름을 규격에 맞추기', 'src/app/backview.ts', "const plain = h('input', { type: 'checkbox', 'data-back': 'plain' });", '켬/끔', '자판 없음'],
  // 636차
  ['front-number', '앞판의 줄과 틈 맞추기 · 맞출 틈과 한계', 'src/app/frontview.ts', "const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-front': key,", '수(소수)', '지킴'],
  ['front-check', '앞판의 줄과 틈 맞추기 · 가로 줄과 세로 줄, 앞판만, 줄마다 맞춘다', 'src/app/frontview.ts', "const x = h('input', { type: 'checkbox', 'data-front': key,", '켬/끔', '자판 없음'],
  // 638차
  ['inside-number', '장 안의 선반 · 서랍 · 칸막이 · 선반의 높이, 칸의 폭', 'src/app/insideview.ts', "const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-inside': key,", '수(소수)', '지킴'],
  // 639차
  ['inside-snap', '장 안의 선반 · 서랍 · 칸막이 · 통만 가까운 줄 구멍에 맞추기', 'src/app/insideview.ts', "const snap = h('input', { type: 'checkbox', 'data-inside': `stack-snap-${k}` });", '켬/끔', '자판 없음'],
  // 640차
  ['inside-top', '장 안의 선반 · 서랍 · 칸막이 · 위쪽 구멍이 위 끝을 따라가기', 'src/app/insideview.ts', "const top = h('input', { type: 'checkbox', 'data-inside': `stack-top-${k}` });", '켬/끔', '자판 없음'],
  ['back-pics', 'SketchUp으로 되돌리기 · 무늬 그림도 담는다', 'src/app/backview.ts', "const pics = h('input', { type: 'checkbox', 'data-back': 'pics' });", '켬/끔', '자판 없음'],
  // 637차
  ['door-number', '짠 문의 홈과 장부 · 홈의 깊이와 여유, 장부, 견줄 값', 'src/app/doorview.ts', "const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-door': key,", '수(소수)', '지킴'],
  ['door-check', '짠 문의 홈과 장부 · 문마다 홈과 장부를 넣는다', 'src/app/doorview.ts', "const x = h('input', { type: 'checkbox', 'data-door': key }", '켬/끔', '자판 없음'],
  // 630차
  ['fit-top', '현장 벽에 맞추기 · 가구의 묶음에 든 상판', 'src/app/fitview.ts', "const box = h('input', { type: 'checkbox', 'data-fit': key });", '켬/끔', '자판 없음'],
  ['niche-number', '가전이 들어갈 자리 · 크기와 거리, 각, 넓이, 무게', 'src/app/nicheview.ts', "const x = h('input', { type: 'text', inputmode: 'decimal', class: 'nest-input', 'data-niche': key,", '수(소수)', '지킴'],
  ['niche-name', '가전이 들어갈 자리 · 가전의 이름', 'src/app/nicheview.ts', "const name = h('input', { type: 'text', class: 'nest-input', 'data-niche': `${id}-name`,", '글(제품의 이름)', '자판 없음'],
  // 621차
  ['redo-day', '다시 만들기 · 다시 만든 날', 'src/app/remakeview.ts', "const day = h('input', { type: 'date', class: 'shop-input shop-day',", '날짜(브라우저의 달력)', '자판 없음'],
  ['redo-both', '다시 만들기 · 무늬를 이은 짝까지', 'src/app/remakeview.ts', "const both = h('input', { type: 'checkbox', 'data-redo': 'both' });", '켬/끔', '자판 없음'],
  ['redo-iron', '다시 만들기 · 다시 살 철물', 'src/app/remakeview.ts', "h('input', { type: 'checkbox', 'data-redo': `iron-${k}` })", '켬/끔', '자판 없음'],
  ['redo-iron-n', '다시 만들기 · 다시 살 수', 'src/app/remakeview.ts', "h('input', { type: 'text', inputmode: 'numeric', class: 'nest-input', 'data-redo': `iron-n-${k}`,", '정수(숫자 자판)', '지킴'],
  // 602차
  ['nest-fill', '재단 배치 · 굳은 원판의 빈 자리에도 앉히기', 'src/app/nestview.ts', "const box = h('input', { type: 'checkbox', class: 'nest-fill' });", '켬/끔', '자판 없음'],
  ['bar-fill', '각재 자르기 · 굳은 원재의 빈 자리에도 앉히기', 'src/app/barview.ts', "const box = h('input', { type: 'checkbox', class: 'nest-fill' });", '켬/끔', '자판 없음'],
  ['shop-hide', '작업장 · 3D에는 남은 것만 보이기', 'src/app/shopview.ts', "const only = h('input', { type: 'checkbox', class: 'shop-hide' });", '켬/끔', '자판 없음'],
  // 561차
  ['compare-file', '견줄 SKP 고르기(보이지 않음)', 'src/app/infotab.ts', "const input = h('input', { type: 'file', hidden: true,", '파일', '자판 없음'],
  ['compare-show', '견주기 탭 · 보일 것', 'src/app/compareview.ts', "const cb = h('input', { type: 'checkbox', 'aria-label': label });", '켬/끔', '자판 없음'],
  ['paper-scale', '그림 저장 · 축척 직접 넣기', 'src/app/printscale.ts', "h('input', { type: 'text', 'aria-label': '축척 직접 넣기', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',", '축척(「1:25」 — 쌍점이 있어 글 자판)', '지킴'],
  ['outline', '윗단계 목록 줄 보이기', 'src/app/infotab.ts', "h('input', { type: 'checkbox', 'data-outline': String(r.index)", '켬/끔', '자판 없음'],
  ['found', '찾은 줄 보이기', 'src/app/infotab.ts', "title: '보이기·숨기기' }), 'aria-label');", '켬/끔', '자판 없음'],
  ['tree', '구성 나무 줄 보이기', 'src/app/infotab.ts', "const cb = h('input', {\n    type: 'checkbox',\n    'aria-label': mixText(mix`${label} 보이기`),", '켬/끔', '자판 없음'],
  ['opt', '태그 탭 보기 체크', 'src/app/panel.ts', "const cb = h('input', { type: 'checkbox', 'aria-label': label });", '켬/끔', '자판 없음'],
  ['tag', '태그 보이기', 'src/app/panel.ts', "h('input', { type: 'checkbox', 'data-tag': t.name", '켬/끔', '자판 없음'],
  ['folder', '태그 폴더 보이기', 'src/app/panel.ts', "h('input', { type: 'checkbox', 'data-folder': String(i)", '켬/끔', '자판 없음'],
  // 유입 ④-1: 처음 화면 「주소로 열기」 창의 파일 주소 칸(type=url — 주소 자판, 같은 사이트 상대 주소도 받아 novalidate). 처음부터 꼴을 맞춰 「지킴」
  ['url', '파일 주소 칸(「주소로 열기」 창)', 'src/app/openurl.ts', "autocorrect: 'off',\n    spellcheck: 'false',\n    enterkeyhint: 'go',", '파일 주소(https·같은 사이트 상대 주소)', '지킴'],
];
const SRC = join(ROOT, 'src/app');
const APP_FILES = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));

describe('337차 소스 글 — (가) 칸 표가 소스에 있고 앱이 만드는 칸 자리가 표와 같다, number·inputmode·contenteditable 0', () => {
  it('칸 자리 179 = 표, 판정 셈(고침 2·지킴 66·자판 없음 111 — 640차 위쪽 구멍이 위 끝을 따라가는 체크·639차 통만 줄 구멍에 맞추는 체크·638차 장 안의 선반 · 서랍 · 칸막이 +1 지킴, 되돌려 줄 파일의 무늬 그림 체크·637차 짠 문의 홈과 장부 +1 지킴과 체크·636차 앞판의 줄과 틈 +1 지킴과 체크·635차 SketchUp으로 되돌리기의 고르기와 체크·634차 이어진 장의 폭 +1 지킴과 체크·633차 위에서 놓는 기구의 길이 +1 지킴과 이름, 체크·632차 가구 속의 조명의 수 +1 지킴과 이름, 체크·631차 벽에 다는 고정의 수 +1 지킴과 이름, 각재의 자리, 체크 둘·630차 가전의 크기 +1 지킴과 이름, 묶음에 든 상판의 체크 +2·627차 상판의 한도와 이음 +1 지킴과 체크 둘·626차 가구마다 확인의 체크 +1·625차 구멍의 길이와 서랍의 수, 붙여넣을 표 +3 지킴과 체크 둘 · 레일의 이름 +3·624차 라우터 프로그램의 값 +1 지킴과 체크 +1·623차 문의 경첩과 쇼바의 수와 붙여넣을 표 +2 지킴과 쇼바의 이름 · 체크 +2·622차 칠하기의 수 +1 지킴과 체크 · 도료의 이름, 끼울 공정의 이름 · 체크 +4·621차 다시 만들기의 수 +1 지킴과 날짜 · 체크 둘 +3·620차 공정 시간과 납기의 수 +1 지킴과 날짜 · 시각 · 체크 +5, 견적서의 다 되는 날 +1·619차 몰린 무게와 그 자리 +2 지킴과 더할 단계의 이름 · 체크 둘 +3·618차 처짐과 넘어짐의 재질마다의 값과 판마다의 무게 +2 지킴과 좌우 뒤집기의 체크 +1·617차 우리 장으로 벽 채우기 +2 지킴과 체크 · 라디오 +2·616차 현장 벽에 맞추기와 재질의 그림 +3 지킴과 체크 +1·615차 마감 바꿔 보기와 제안서 +7 지킴과 색 둘 · 체크 +3, 얹은 선반의 체크 +1·614차 크기를 바꾼 가구의 크기와 표 +1 지킴과 체크 +1·613차 철물 구멍의 틀의 이름과 수 +2 지킴과 체크 +1 · 굳은 원판의 남는 토막 +1·612차 켜는 차례의 톱의 한계 +1 지킴과 체크 +1·611차 무늬 잇기의 문짝 사이와 더할 번호 +2 지킴·610차 발주 목록 +3 지킴과 체크 셋 · 날짜 +4·609차 여러 현장의 벌 수와 원판 값 +2 지킴과 이름 · 급함 +2·608차 설치도의 문의 크기 +1 지킴·607차 현장의 이름 +1·606차 포장과 출고의 값 +1 지킴과 체크 +1·605차 견적서의 글 +2 지킴과 체크 둘 · 날짜 +3·604차 만들기 전 점검의 값 +1 지킴과 볼 것 +1·602차 굳은 장의 빈 자리에도 앉히기 체크 둘 +2·601차 작업장 화면의 번호 칸 +1 지킴과 체크 +1·600차 업체 견본의 체크 +1과 도면 한 벌의 글 +1 지킴, 체크 +2·599차 재단 의뢰표의 글 +1 지킴과 체크 +1·598차 재료비의 값 +1 지킴·597차 철물의 조각 빼기 +2·596차 철물 목록의 체크 +1·595차 이미 자른 개수 +1 지킴과 재료로 쓸 남은 부품 +1·593차 이름표의 가구 넣기 +1·592차 가구마다 나눠 넣기 +1과 가구 번호 칸 둘 +2 지킴·591차 작업 묶음의 체크 둘 +2·590차 조립 그림의 몇째와 치수 도면의 체크 둘 +3·589차 조립 그림의 번호 보이기와 막대 +2·588차 가공 도면의 번호 칸 +1 지킴과 체크 +1·583차 「그 변 모두」 +1·579차 각재 자르기 칸 +1 지킴·578차 다시 자를 부품의 갈래 +1·575차 테이프 두께 +1 지킴·574차 엣지로 셀 재질 +1·571차 이름표 칸 +1 지킴·565차 재단 배치 +2·563차 원 바꾸기 둘·판 부품 범위 +3· 유입 ④-1 파일 주소 칸 +1 지킴·559차 3D 파일 저장 창 +2 자판 없음·560차 자르기 칸 +1·561차 견주기 둘 +2, 축척 칸 +1 지킴)', () => {
    const c = checker();
    for (const [key, , file, snippet, , verdict] of SITES) c.see(`표 ${key}(${verdict}) — ${file}에 ${JSON.stringify(snippet)}`, read(file).includes(snippet));
    const counts = (v: Verdict): number => SITES.filter((r) => r[5] === v).length;
    c.see(`표 셈: 칸 ${SITES.length}·고침 ${counts('고침')}·지킴 ${counts('지킴')}·자판 없음 ${counts('자판 없음')}`, SITES.length === 179 && counts('고침') === 2 && counts('지킴') === 66 && counts('자판 없음') === 111);
    // 앱이 칸을 만드는 자리(h('input'·'textarea')·createElement) — 새 칸이 생기면 표에 더하고 꼴을 판정한다
    const made: string[] = [];
    for (const f of APP_FILES) for (const m of read(`src/app/${f}`).matchAll(/\bh\('(input|textarea)'|createElement\('(input|textarea)'\)/g)) made.push(`${f} ${m[1] ?? m[2]}`);
    c.see(`앱이 만드는 칸 자리 ${made.length}(표 ${SITES.length}): ${made.join(' · ')}`, made.length === SITES.length);
    // 595차: 이미 자른 개수도 같다
    // 592차: 정수만 받는 가구 번호 칸 하나는 숫자 자판(음수·소수·단위가 없다)
    // (다) number 칸·inputmode 값 0(측정값 칸은 글 자판 — 133차), contenteditable을 켜는 자리 0
    for (const f of APP_FILES) {
      const t = read(`src/app/${f}`);
      c.see(`(다) ${f}: type number`, !/type: 'number'/.test(t));
      c.see(`(다) ${f}: inputmode 값`, f === 'insideview.ts' || f === 'doorview.ts' || f === 'frontview.ts' || f === 'rowview.ts' || f === 'dropview.ts' || f === 'lightview.ts' || f === 'hangview.ts' || f === 'nicheview.ts' || f === 'topview.ts' || f === 'holeview.ts' || f === 'railview.ts' || f === 'routeview.ts' || f === 'hingeview.ts' || f === 'paintview.ts' || f === 'remakeview.ts' || f === 'leadview.ts' || f === 'resizeview.ts' || f === 'checkview.ts' || f === 'runview.ts' || f === 'finishview.ts' || f === 'furnview.ts' || f === 'recut.ts' || f === 'costview.ts' || f === 'shopview.ts' || f === 'quoteview.ts' || f === 'loadview.ts' || f === 'installview.ts' || f === 'poolview.ts' || f === 'stockview.ts' || f === 'matchview.ts' || f === 'nestview.ts' || !/\binputmode: '|\.inputMode = /.test(t));
      c.see(`${f}: contenteditable 켬`, !/contenteditable: |\.contentEditable = /i.test(t));
    }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 틀(help336 꼴) ─────────────────────────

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
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { active: boolean; dispose(): void } | null;
  vcb: { el: HTMLFormElement; input: HTMLInputElement };
  panel: { el: HTMLElement; show(d: SkpDoc | null): void };
  els: { secRange: HTMLInputElement; camBar: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  toggleMeasure(on?: boolean): void;
  toggleProtractor(): void;
  setMeasureMode(m: null): void;
  setSectionAxis(axis: 'x' | 'y' | 'z' | null): void;
  openCamBar(): void;
  savePng(): void;
  stopSlideshow(): void;
  openAddress(): void;
  urlDialog: (() => void) | null;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);

/** 앱 안 칸 → 표 열쇠(차례대로 — 찾은 줄은 나무 줄보다 먼저) */
const KEYS: [key: string, sel: string][] = [
  ['vcb', 'input.vcb-input'],
  ['search', 'input.search-input'],
  ['sec-range', 'input.sec-range'],
  ['fov-range', 'input.fov-range'],
  ['file', 'input[type=file]'],
  ['export-size', '.export-dialog input[type=radio][name=export-size]'],
  ['export-check', '.export-dialog input[type=checkbox]'],
  ['opt', 'label.prow.opt > input[type=checkbox]'],
  ['tag', 'input[type=checkbox][data-tag]'],
  ['folder', 'input[type=checkbox][data-folder]'],
  ['outline', 'input[type=checkbox][data-outline]'],
  ['found', '.search-row > input[type=checkbox]'],
  ['tree', '.trow > input[type=checkbox]'],
  ['attr', 'textarea.attr-full'],
  ['url', 'input.ou-input'],
  ['scale', '.ex-print input[type=text]'],
];
const keyOf = (el: Element): string | null => KEYS.find(([, s]) => el.matches(s))?.[0] ?? null;
const ATTRS = ['type', 'inputmode', 'autocomplete', 'autocapitalize', 'autocorrect', 'spellcheck', 'enterkeyhint', 'readonly', 'name'] as const;
const props = (el: Element | null | undefined): Record<string, string | null> => Object.fromEntries(ATTRS.map((k) => [k, el?.getAttribute(k) ?? null]));
/** 글을 치는 칸의 꼴(받는 값에 맞춘 것) */
const TEXT_FIELDS: Record<string, Record<string, string | null>> = {
  // 측정 값: 글 자판(앞 −·:·단위 — 133차), 자동 대문자·자동 고침·맞춤법 끔, 자동 완성 끔, Enter = 완료
  vcb: { type: 'text', inputmode: null, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done', readonly: null, name: null },
  // 찾기 글(이름): 찾기 자판(Enter = 찾기), 자동 고침·맞춤법·자동 완성 끔 — 자동 대문자는 결과를 바꾸지 않아 둠(285차)
  search: { type: 'search', inputmode: null, autocomplete: 'off', autocapitalize: null, autocorrect: 'off', spellcheck: 'false', enterkeyhint: null, readonly: null, name: null },
  // 파일 주소(유입 ④-1): 주소 자판(type=url), 자동 대문자·자동 고침·맞춤법·자동 완성 끔, Enter = 이동(열기)
  url: { type: 'url', inputmode: null, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', readonly: null, name: null },
  // 축척(561차): 글 자판(「1:25」의 쌍점), 자동 대문자·자동 고침·맞춤법·자동 완성 끔
  scale: { type: 'text', inputmode: null, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: null, readonly: null, name: null },
};
const READ_ONLY = new Set(['attr', 'copy']);
const NO_KEYS = new Set(['range', 'checkbox', 'radio', 'file']);

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let root: HTMLElement;
let dispose: (() => void) | undefined;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — help336과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist'), import('../../src/app/scenecam'), import('../../src/app/exporter')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 넓은 마우스 화면(어느 질의도 맞지 않음)
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: false,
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
  const u = URL as unknown as Record<string, unknown>;
  const urls = [u.revokeObjectURL];
  u.revokeObjectURL = (): void => undefined;
  undo.push(() => ([u.revokeObjectURL] = urls));
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  undo.push(() => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onError);
  });
  history.replaceState(null, '', '/opencad-skp/');
  root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  dispose = await installLocalization(root);
  await settle();
});
afterAll(() => {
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

describe('337차 실제 앱 — 칸마다 받는 값에 맞는 자판·자동 완성·자동 대문자·자동 고침, 사용자 정보 칸 0', () => {
  it('첫 화면 · 줄자·각도기 측정값 칸 · 카메라 띠 · 단면 · 태그 탭 · 구성 탭(찾기) · 그림 저장 창 · 복사', async () => {
    const c = checker();
    const errs = uncaught.length;
    const seen = new Map<string, number>();
    const tally: string[] = [];
    /** 칸 하나의 꼴을 판정한다 */
    const judge = (state: string, key: string, el: Element | null | undefined): void => {
      seen.set(key, (seen.get(key) ?? 0) + 1);
      const p = props(el);
      // (나) 1.3.5: 사용자 정보 자동 완성 토큰을 둔 칸 0 — 칸마다 autocomplete는 off나 없음
      c.see(`${state}: (나) ${key} autocomplete 「${p.autocomplete}」`, p.autocomplete === null || p.autocomplete === 'off');
      const want = TEXT_FIELDS[key];
      if (want) c.see(`${state}: (다)·(라)·(마)·(바) ${key} 꼴 ${JSON.stringify(p)} — 기대 ${JSON.stringify(want)}`, JSON.stringify(p) === JSON.stringify(want));
      else if (READ_ONLY.has(key)) c.see(`${state}: ${key} 읽기 전용 아님 ${JSON.stringify(p)}`, p.readonly !== null);
      else c.see(`${state}: ${key} 자판이 뜨는 꼴 ${JSON.stringify(p)}`, NO_KEYS.has(p.type ?? ''));
    };
    /** 상태 하나: 앱 안 모든 칸(숨은 것 포함) — 표 밖 칸·number 칸·contenteditable 0 */
    const take = (state: string): void => {
      const fields = [...root.querySelectorAll('input, textarea')];
      for (const el of fields) {
        const key = keyOf(el);
        c.see(`${state}: 표 밖 칸 ${el.localName}[type=${el.getAttribute('type')}].${el.className}`, !!key);
        if (key) judge(state, key, el);
      }
      c.see(`${state}: (다) number 칸 ${root.querySelectorAll('input[type=number]').length}`, root.querySelectorAll('input[type=number]').length === 0);
      c.see(`${state}: contenteditable ${root.querySelectorAll('[contenteditable]').length}`, root.querySelectorAll('[contenteditable]').length === 0);
      tally.push(`${state} ${fields.length}`);
    };

    // 1. 첫 화면(문서 없음): 단면 위치 막대·숨은 파일 칸·시야각 막대(숨은 띠 안)
    take('첫 화면');
    // 1-1. 처음 화면 「주소로 열기」 창(유입 ④-1 — 문서 몸에 붙는 모달): 파일 주소 칸, 칸을 든 form은 action 없음
    a.openAddress();
    await settle();
    judge('주소로 열기 창', 'url', document.querySelector('input.ou-input'));
    c.see(`(마) 주소 창 form action 「${document.querySelector('form.ou-main')?.getAttribute('action')}」`, document.querySelector('form.ou-main')?.getAttribute('action') === null);
    a.urlDialog?.();
    await settle();
    c.see('시험 틀: 주소 창 닫힘', !document.querySelector('.ou-box'));

    // 2. 문서 + 줄자: 측정값 칸(길이) — (마) 칸을 든 form은 action 없음(보낼 곳이 없어 브라우저가 친 값을 기억할 까닭 없음)
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    const d = createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
    await a.setDoc(d);
    a.toggleMeasure(true);
    await until(() => !!a.measureTool?.active && !a.vcb.el.hidden, '줄자 켜기 — 측정값 칸');
    take('줄자 측정값 칸');
    c.see(`(마) 측정값 칸 form action 「${a.vcb.el.getAttribute('action')}」`, a.vcb.el.getAttribute('action') === null && a.vcb.el.localName === 'form');

    // 3. 각도기: 같은 측정값 칸(각도) — 종류가 바뀌어도 꼴 그대로
    a.toggleProtractor();
    await until(() => !a.vcb.el.hidden && a.vcb.el.querySelector('label')?.textContent === '각도', '각도기 — 측정값 칸 각도');
    take('각도기 측정값 칸');
    a.setMeasureMode(null);
    await settle();

    // 4. 카메라 띠 · 5. 단면 X(막대 켜짐)
    a.openCamBar();
    await settle();
    c.see('시험 틀: 카메라 띠 열림', !a.els.camBar.hidden);
    take('카메라 띠');
    a.setSectionAxis('x');
    await settle();
    c.see(`시험 틀: 단면 위치 막대 켜짐 disabled=${a.els.secRange.disabled}`, !a.els.secRange.disabled);
    take('단면 X');
    a.setSectionAxis(null);
    await settle();

    // 6. 태그 탭 · 7. 구성 탭(찾기 칸 — 친 뒤 찾은 줄)
    a.setPanelOpen(true);
    d.panelTab = 'tags';
    a.panel.show(d);
    await settle();
    take('태그 탭');
    d.panelTab = 'outline';
    a.panel.show(d);
    await settle();
    take('구성 탭');
    const search = root.querySelector<HTMLInputElement>('input.search-input');
    const first = (root.querySelector('.trow .name')?.firstChild?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 2);
    c.see(`시험 틀: 찾기 칸·첫 줄 이름 「${first}」`, !!search && !!first);
    if (search && first) {
      search.value = first;
      search.dispatchEvent(new Event('input', { bubbles: true }));
      await until(() => !!root.querySelector('.search-row'), '찾은 줄');
      await settle();
      take('구성 탭 찾기');
    }

    // 8. 그림 저장 창: 크기 고르기·체크 둘
    a.savePng();
    await until(() => !!document.querySelector('.export-dialog'), '그림 저장 창');
    await settle();
    take('그림 저장 창');
    a.savePng();
    await settle();

    // 9. 복사(클립보드 API가 없을 때 숨긴 글 칸) — 칸이 있는 동안의 꼴
    const nav = navigator as unknown as Record<string, unknown>;
    const doc = document as unknown as Record<string, unknown>;
    const hadExec = Object.prototype.hasOwnProperty.call(doc, 'execCommand');
    const oldExec = doc.execCommand;
    let copyEl: Element | undefined;
    Object.defineProperty(nav, 'clipboard', { value: undefined, configurable: true });
    doc.execCommand = (): boolean => {
      copyEl = [...document.body.children].find((n) => n.localName === 'textarea');
      return true;
    };
    try {
      c.see('시험 틀: 복사 됨', await copyText('1200 mm'));
    } finally {
      Reflect.deleteProperty(nav, 'clipboard');
      if (hadExec) doc.execCommand = oldExec;
      else Reflect.deleteProperty(doc, 'execCommand');
    }
    c.see('시험 틀: 복사 칸을 봄', !!copyEl);
    judge('복사', 'copy', copyEl);

    // 꼭 본 칸(예제 모형에 있는 것) — 속성 전체 값(attr)·태그 폴더·윗단계 목록·보기 체크는 예제에 따라 없을 수 있어 소스 표로만
    for (const k of ['vcb', 'search', 'sec-range', 'fov-range', 'file', 'export-size', 'export-check', 'tag', 'tree', 'found', 'copy', 'url']) c.see(`시험 틀: ${k} 칸을 보지 못함`, (seen.get(k) ?? 0) > 0);
    expect(c.bad, `어긴 것 ${c.bad.length} · 셈 ${tally.join(' / ')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
