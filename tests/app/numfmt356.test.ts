// @vitest-environment jsdom
/**
 * 356차 (A) 숫자 표시 일관성 감사(NC 342차 주제). 같은 값이 화면 곳곳(상태 막대·패널 정보 탭·아래 띠 측정·말풍선·aria 글)에서
 * ① 같은 자릿수·같은 셈 수 꼴, ② 「-0」 0, ③ 지수 꼴(「1e-7」·「1e+21」) 0, ④ 한 화면 안 셈 수의 자릿수 구분 꼴 하나, ⑤ 길이 자릿수가 모형 단위 정밀도를 따름.
 * 고친 것: 상태 막대 경고 수(app.ts refreshStatus)가 날 수(「경고 1008」)라 같은 값의 정보 탭 경고 칸 머리(「경고 1,008개」)·같은 막대의 「면 1,234,567」과
 * 꼴이 갈렸다 — 셈 수 도우미 fmtCount로(새 도우미·새 원문 0, 사전 틀 「경고 {0}」 그대로).
 * (1) 소스: src/app 코드 줄에서 한글 낱말 + 빈칸 바로 뒤에 끼운 템플릿 자리 가운데 수 도우미(fmtCount·fmtNum·fmtPt·formatBytes·formatMs·formatLength·
 *     formatArea·formatVolume·formatAngle·decimalText·toLocaleString('ko-KR'))를 비킨 자리는 판정 표(RAW — 글·이름·한도 1,000 아래 수·작은 수)와 같다.
 *     새 자리는 판정과 함께 표에 더해야 통과한다(셈 낱말 「개·자」 바로 앞 자리는 236차 numform236이 본다).
 * (2) 실제 앱(SkpViewerApp + 번역층 — 해석 워커·뷰어 없이, longname276 꼴): 메모리에서 만든 문서(파일 픽스처 0 — 면 1,234,567·모서리 2,500·
 *     경고 1,008·범위에 -0.0004·1e-7·1e21·줄자 축 성분 -0.0004·1e-7)를 상태 막대·패널 정보 탭·아래 띠에 보이고 한국어·영어에서 ①~⑤.
 * 둔 것·결정 거리는 .runtime/r356/numfmt-table.md(formatMs·formatBytes 반올림 경계, 정보 탭 범위·점 좌표 소수 1자리(장면 단위), 독일어 셈 수 쉼표 — 236차, 속성 값 날 글).
 * 번역층 기다림은 DOM이 잇달아 조용할 때까지(마감 5초 — 공용 규칙 13번), 탭 몸통·속성 사전·그림 저장 조각은 beforeAll에서 미리 받는다(5번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SceneIssue } from 'opencad-viewer3d';
import { TRACK_MAX } from 'opencad-viewer3d/track';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SkpViewerApp } from '../../src/app/app';
import { MAX_SECTION_PLANES, MEASURE_LOG_LIMIT, type SkpDoc } from '../../src/app/doc';
import { installLocalization } from '../../src/app/i18n';
import { MAX_GUIDE_LINES, MAX_GUIDE_POINTS, type MeasureToolResult } from '../../src/app/measure';
import { loadPanelTabs, type Panel } from '../../src/app/panel';
import { DEFAULT_UNITS, type UnitsDisplay } from '../../src/app/units';
import { rowDoc } from './rowdoc';

// ───────────────────────── (1) 소스 ─────────────────────────

const APP = resolve(__dirname, '../../src/app');
/** 주석 줄과 줄 끝 주석을 뺀 줄(numform236 codeLines 꼴 — 줄 차례는 그대로) */
const codeLines = (text: string): string[] =>
  text.split('\n').map((l) => (/^\s*(?:\/\/|\/\*|\*)/.test(l) ? '' : l.replace(/(^|[\s;,){])\/\/(?!\/).*$/, '$1')));
/** 한글 낱말 + 빈칸 바로 뒤에 끼운 템플릿 자리(548차: 자리 안의 한 겹 { } — 수 도우미의 옵션 — 까지) */
const SLOT = /(?<=[가-힣] )\$\{((?:[^{}]|\{[^{}]*\})*)\}/g;
/** 수 도우미 */
const GROUPED = /^(?:fmtCount|fmtNum|fmtPt|formatBytes|formatMs|formatLength|formatArea|formatVolume|formatAngle|decimalText)\(|\.toLocaleString\('ko-KR'\)$/;
const FILE_TEXT = '파일 글(이름·태그·경로) — 수가 아님';
const GUIDES = '한도 아래 셈 수 — 안내점·안내선 한도(MAX_GUIDE_POINTS·MAX_GUIDE_LINES)';
const DEPTH = '작은 수 — 나무 단계(정의 겹 한도 아래)';
/** 수 도우미를 비킨 자리(「파일 식」 → 판정). 356차 셈: 자리 98 — 수 도우미 61 · 표 37자리(열쇠 29) */
const RAW: Record<string, string> = {
  "app.ts systemPrefersDark() ? '어두움' : '밝음'": '글 — 테마 낱말',
  "app.ts this.theme === 'dark' ? '어두움' : '밝음'": '글 — 테마 낱말',
  'app.ts unitSummary(info, d.scene.units)': '글 — 단위 이름',
  'app.ts this.measureLog.length': '한도 아래 셈 수 — 최근 측정 기록 칸 수(MEASURE_LOG_LIMIT)',
  // 561차 앞 판과 견주기: 길이는 n()·box()가 fmtNum으로, 나머지는 파일 글
  'compareview.ts n(r.moved)': '수 도우미 — fmtNum을 감싼 길이(rowDetails n)',
  'compareview.ts box(r.size[0])': '수 도우미 — fmtNum을 감싼 크기 셋(rowDetails box)',
  'compareview.ts r.color[0]': '글 — 색(#rrggbb)',
  // 563차 판 부품 목록: 길이는 n()이 fmtNum으로, 나머지는 파일 글. 저장한 크기 둘은 fmtNum(saveDxf)
  'platesview.ts list(r.mats)': FILE_TEXT,
  'platesview.ts list(edges)': FILE_TEXT,
  'platesview.ts list(r.tags)': FILE_TEXT,
  "platesview.ts rest.depths.map(n).join(', ')": '수 도우미 — fmtNum을 감싼 길이(plateDetails n)',
  'platesview.ts w': '수 도우미 — fmtNum으로 적은 크기(saveDxf)',
  // 564차 옆면 구멍: 부르는 쪽이 준 n(세부는 fmtNum, CSV는 다른 칸과 같은 num)으로 적은 길이
  'platetext.ts n(edge)': '수 도우미 — 받은 n으로 적은 변의 길이(boreTexts)',
  'platetext.ts n(d)': '수 도우미 — 받은 n으로 적은 지름(boreTexts)',
  'platetext.ts deep': '수 도우미 — 받은 n으로 적은 깊이(boreTexts)',
  'platetext.ts n(z)': '수 도우미 — 받은 n으로 적은 앞면에서의 거리(boreTexts)',
  'platetext.ts at': '수 도우미 — 받은 n으로 적은 자리들(boreTexts)',
  // 572차 두 판의 부품 견주기: 길이는 받은 n으로(화면은 fmtNum, CSV는 다른 칸과 같은 num), 나머지는 파일 글
  'versusview.ts n(d!)': '수 도우미 — 받은 n으로 적은 지름(workName)',
  'versusview.ts n(d)': '수 도우미 — 받은 n으로 적은 지름이나 폭(workName)',
  'versusview.ts n(len)': '수 도우미 — 받은 n으로 적은 길이(workName)',
  'versusview.ts n(depth)': '수 도우미 — 받은 n으로 적은 깊이(workName)',
  'versusview.ts at': '수 도우미 — 받은 n으로 적은 자리들(versusSay)',
  "versusview.ts g.map((w) => w.q.at!.map(n).join(' / ')).join(sep)": '수 도우미 — 받은 n으로 적은 자리들(versusSay)',
  'versusview.ts k': '수 도우미 — fmtCount로 적은 「앞 → 지금」(versusSums)',
  'versusview.ts put(names(rows[p.row]!))': FILE_TEXT,
  'versusview.ts m0': FILE_TEXT,
  'versusview.ts e0': FILE_TEXT,
  'versusview.ts F(v.units[0])': '글 — 단위 이름',
  'versusview.ts F(v.units[1])': '글 — 단위 이름',
  // 565차 재단 배치: 길이는 n()이 fmtNum으로
  // 591차: 작업 묶음의 원판 배치에 적는 톱날 폭과 가장자리 여유
  'nestview.ts this.len(board.kerf ?? plan.setup.kerf)': '수 도우미 — fmtNum을 감싼 길이(len)',
  'nestview.ts this.len(board.trim ?? plan.setup.trim)': '수 도우미 — fmtNum을 감싼 길이(len)',
  'nestview.ts this.len(g.thick)': '수 도우미 — fmtNum을 감싼 길이(what)',
  "nestview.ts joinMixed(g.mats.map((x) => [nameText(x)]), ', ')": FILE_TEXT,
  // 566차: 묶음마다 다른 원판의 쓸 자리(room이 n으로 적은 글), 옆면 홈의 크기(받은 n으로)
  'nestview.ts l': '수 도우미 — n으로 적은 쓸 자리의 길이(result room)',
  'nestview.ts l0': '수 도우미 — n으로 적은 쓸 자리의 길이(result room)',
  // 595차 남은 부품에서 쓸 수 있는 자리와, 남은 부품의 번호
  'nestview.ts n(sheet.scrap.room[0])': '수 도우미 — fmtNum을 감싼 길이(boards n)',
  'nestview.ts n(sheet.scrap.room[1])': '수 도우미 — fmtNum을 감싼 길이(boards n)',
  'nestview.ts n(sheet.scrap.room[2])': '수 도우미 — fmtNum을 감싼 길이(boards n)',
  'spares.ts no': '번호 — 부품 번호(이름표에 적힌 꼴 그대로, 자릿수 묶음 없음)',
  'spares.ts unit': '번호 — 가구 번호(〃)',
  "spares.ts F(nos.join(', '))": '번호 — 가구 번호들(〃)',
  'spares.ts size(room[2], room[3])': '수 도우미 — fmtNum을 감싼 길이 × 폭(NestView.len)',
  // 596차 켰다고 기억한 남은 부품과 철물 목록
  'spares.ts x.no': '번호 — 부품 번호(〃)',
  'goodsview.ts u.no': '번호 — 가구 번호(〃)',
  'goodsview.ts runText(runsOf(nos))': '번호 — 부품 번호들(〃)',
  "goodsview.ts joinMixed(k.mats.map((x) => [nameText(x)]), ', ')": FILE_TEXT,
  'goodsview.ts F(mixText(names({ names: [...own] })))': FILE_TEXT,
  // 574차 옆면 재질의 변
  'edgeview.ts n(all)': '수 도우미 — fmtNum을 감싼 길이의 합(EdgeView.render n)',
  'edgeview.ts n(inner)': '수 도우미 — fmtNum을 감싼 구멍 둘레의 합(EdgeView.render n)',
  // 575차 재단 크기
  'edgeview.ts area(said.size)': '파일 글 — DXF의 부품 글(다른 DXF 글과 같은 num, 자릿수 묶음 없음)',
  'edgeview.ts area(r.size)': '파일 글 — DXF의 부품 글(다른 DXF 글과 같은 num, 자릿수 묶음 없음)',
  'labelview.ts size': '수 도우미 — fmtNum으로 적은 길이 × 폭 × 두께(labelTexts area)',
  'labelview.ts area([...c.size, r.size[2]], 2)': '수 도우미 — fmtNum으로 적은 재단 길이 × 폭 × 두께(labelTexts area)',
  'joinview.ts nameText(mat)': FILE_TEXT,
  // 602차 굳은 원판과 원재
  "barview.ts x.laid!.free.map((p) => this.len(p.dx)).join(', ')": '수 도우미 — fmtNum을 감싼 빈 자리의 길이들(holeForm)',
  'barview.ts this.len(x.laid.kerf)': '수 도우미 — fmtNum을 감싼 굳은 때의 톱날 폭(stockName)',
  'nestview.ts this.holeSaid(free)': '수 도우미 — fmtNum을 감싼 빈 자리의 가로 × 세로들(holeSaid)',
  'nestview.ts this.len(laid.board.kerf)': '수 도우미 — fmtNum을 감싼 굳은 때의 톱날 폭(sawOf)',
  'nestview.ts this.len(laid.board.trim)': '수 도우미 — fmtNum을 감싼 굳은 때의 가장자리 여유(sawOf)',
  // 610차 가진 재료와 발주: 두께와 크기(at은 this.len — fmtNum을 감쌈), 수량(this.count · this.units · n은 fmtCount나 그 언어의 소수점으로 적은 길이), 합(moneyText), 철물의 재질들
  "poolview.ts joinMixed(g.mats.map((x) => [nameText(x)]), ', ')": '글 — 재질의 이름들',
  'stockview.ts F(mixText(this.count(kind, have)))': '수 도우미 — fmtCount나 길이를 감싼 수량',
  'stockview.ts F(mixText(this.count(kind, held.get(x.id)!)))': '〃',
  'stockview.ts F(mixText(this.count(kind, wait)))': '〃',
  // 620차: 공정 시간과 납기
  'leadneeds.ts no': '번호 — 가구 번호(묶지 않는다)',
  'leadview.ts b': '60 아래 — 시간의 나머지 분',
  'leadview.ts F(this.date(x.latest))': '글자(날짜 — Intl이 적는다)',
  'leadview.ts F(this.hm(more.secs))': '수 도우미 — fmtCount를 감싼 시간',
  'leadview.ts F(this.step(slow))': '글자(공정의 이름)',
  'leadview.ts F(c.nos.join(\', \'))': '번호 — 부품 번호와 몇째(묶지 않는다)',
  'leadview.ts F(this.hm(act))': '수 도우미 — fmtCount를 감싼 시간',
  'leadview.ts F(this.hm(est))': '〃',
  'leadview.ts F(this.hm(3600 * v))': '〃',
  // 622차: 칠하기와 각재 다시 만들기
  // 623차: 도료의 이름을 셈하는 데로 옮김, 모음의 칠할 넓이, 쐐기의 폭, 문의 경첩과 쇼바
  'paintjob.ts called(p)': '글자(도료의 이름 — 비었으면 「이름 없는 도료」)',
  "poolview.ts F(areaText(coatOf(job), this.unit === 'in'))": '수 도우미 — fmtNum으로 적은 넓이와 단위',
  'runview.ts F(this.len(Math.max(0, near)))': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'runview.ts F(this.len(Math.max(0, far)))': '〃',
  "hingeview.ts F(`${x.stay.lo === null ? '–' : this.lf(x.stay.lo / x.stay.n)} ~ ${x.stay.hi === null ? '–' : this.lf(x.stay.hi / x.stay.n)}`)": '수 도우미 — fmtNum으로 적은 값과 단위(this.lf)',
  'hingeview.ts F(mixText(row(q.part)))': '글자(부품의 이름)',
  // 626차: 가구마다 확인의 낱낱과 위아래로 여는 문
  'hingeview.ts F(mixText(partsName(this.model!, this.list!, this.furn, [q.part])))': '글자(부품의 이름)',
  'hingeview.ts F(this.long(x.wide))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'hingeview.ts F(this.needText(x))': '수 도우미 — fmtCount로 적은 경첩의 수(this.needText)',
  'railview.ts F(fmtNum(least, 0))': '수 도우미 — fmtNum',
  'railview.ts F(this.heavy(x.load!))': '수 도우미 — fmtNum으로 적은 무게와 단위(this.heavy)',
  'railview.ts F(this.heavy(x.rail!.kg!))': '수 도우미 — fmtNum으로 적은 무게와 단위(this.heavy)',
  'railview.ts F(this.long(x.depth!))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.long(x.drawn!))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.long(x.hit!.at))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.sagText(x))': '수 도우미 — fmtNum(this.sagText)',
  'railview.ts put(this.model!.irons.get(x.hit!.to) ?? partsName(this.model!, this.list!, this.furn, [x.hit!.to]))': '글자(부품의 이름)',
  // 625차: 콘센트와 전선 구멍, 서랍과 레일
  'holeview.ts this.len(CLEAR)': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'holeview.ts this.len(hole.r!)': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'holeview.ts w': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'poolview.ts no': '번호 — 가구 번호',
  'topview.ts this.len(x.s)': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'topview.ts this.len(post)': '〃',
  'topview.ts this.len(hole)': '〃',
  'topview.ts this.len(LONG)': '〃',
  // 631차: 벽에 다는 장의 고정, 나머지와 겹치거나 벌어진 것
  'hangview.ts F(letterOf(k))': '벽의 글자(A, B) — 수가 아님',
  'hangview.ts this.long(by)': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'hangview.ts this.long(fix!.thin!)': '〃',
  'hangview.ts this.long(box[1] - box[0])': '〃',
  'hangview.ts this.long(u - refOf(this.lay!, wall))': '〃',
  'hangview.ts this.long(off)': '〃',
  'hangview.ts this.long(x.out)': '〃',
  'hangview.ts l(plan.dots.map((p) => p.u - ref))': '수 도우미 — this.n(fmtNum)으로 적은 자리들',
  'hangview.ts l(plan.dots.map((p) => p.z - floor))': '〃',
  'hangview.ts this.long(x.foot - floor)': '〃',
  'hangview.ts F(this.share(alone))': '수 도우미 — fmtNum으로 적은 몫(%)',
  'hangview.ts F(down(pass))': '수 도우미 — fmtNum으로 적은 힘과 무게(this.force · this.heavy)',
  'hangview.ts F(down(v))': '〃',
  'hangview.ts this.share(plan!.worst)': '수 도우미 — fmtNum으로 적은 몫(%)',
  'hangview.ts this.force(plan.force.reduce((m, f) => Math.max(m, f.down), 0))': '수 도우미 — fmtNum으로 적은 힘과 단위',
  'hangview.ts this.force(plan.force.reduce((m, f) => Math.max(m, f.out), 0))': '〃',
  'resizeview.ts F(uiText(END[axis][side]))': '옮긴 글(어느 끝인가)',
  'resizeview.ts this.len(0 - by)': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  // 632차: 가구 속의 조명
  'lightview.ts mm': '수 도우미 — this.len(fmtNum)으로 적은 길이와 단위',
  'lightview.ts least': '〃',
  'lightview.ts off': '〃',
  'lightview.ts this.watt(c.by ?? 0)': '수 도우미 — fmtNum으로 적은 용량과 단위(W)',
  'lightview.ts this.watt(watts)': '〃',
  // 633차: 위에서 놓는 인덕션과 개수대, 조립 설명서의 조명과 전선
  'dropview.ts F(this.len(b.by[0]))': '수 도우미 — this.len(fmtNum)으로 적은 길이와 단위',
  'dropview.ts F(this.len(b.by[1]))': '〃',
  'dropview.ts F(this.len(b.by[2]))': '〃',
  'dropview.ts F(this.len(c.left))': '〃',
  'dropview.ts F(this.len(hole.lo[0] - x.cab[0]))': '〃',
  'dropview.ts F(this.len(m.back.by + hole.hi[1] - p[1]))': '〃',
  'dropview.ts F(this.len(m.by))': '〃',
  'dropview.ts F(this.len(m.front.by))': '〃',
  'dropview.ts F(this.len(m.need))': '〃',
  'dropview.ts F(this.len(q.by))': '〃',
  'dropview.ts F(this.len(q.need))': '〃',
  'dropview.ts F(this.size([item.c, item.e]))': '〃',
  'dropview.ts this.len(item!.r)': '〃',
  'dropview.ts this.len(x.over)': '〃',
  'dropview.ts this.len(x.seam.by)': '〃',
  'dropview.ts this.len(x.seam.need)': '〃',
  'dropview.ts this.len(x.thin)': '〃',
  'dropview.ts left': '〃',
  'dropview.ts low': '〃',
  'dropview.ts F(uiText(ENDS[side]))': '옮긴 글(상판의 어느 끝인가)',
  // 634차: 본체의 자리와 이어진 장의 폭 나누기, 두 화면이 함께 쓰는 까닭의 글(sizetext.ts — 길이는 부르는 쪽의 this.len)
  'dropview.ts this.len(item.ox)': '수 도우미 — this.len(fmtNum)으로 적은 길이와 단위',
  'dropview.ts this.len(item.oy)': '〃',
  // 635차: 줄째로 높이와 깊이, SketchUp으로 되돌리기
  'rowview.ts now[0]': '〃',
  'rowview.ts now[1]': '〃',
  // 636차: 앞판의 줄과 틈
  'frontview.ts far': '〃',
  // 638차: 장 안의 선반 · 서랍 · 칸막이(가구의 길이 — 만을 넘지 않음), 곧은 자로 걷을 폭
  'insideview.ts other': '걸리는 것의 이름(글)',
  'insideview.ts far': '수 도우미 — this.len(fmtNum)으로 적은 길이',
  'insideview.ts put(this.part(i))': '칸막이의 이름(글)',
  'insideview.ts this.len(by)': '〃(수 도우미)',
  'insideview.ts this.len(-by)': '〃',
  // 639차: 쌓인 서랍 — 줄 구멍에서 벗어난 만큼과 앞판에 남는 높이
  'insideview.ts F(this.len(Math.abs(s.astray)))': '〃',
  'insideview.ts F(this.len(fail.by))': '〃',
  // 640차: 문을 몇 단으로 나눴나
  'insideview.ts F(fmtCount(p.slots.length))': '수 도우미 — fmtCount로 적은 단수',
  'insideview.ts F(this.len(held.by))': '〃(수 도우미) — 문이 덜 덮은 폭',
  'sawview.ts t.len(out)': '〃(곧은 자로 걷을 폭)',
  // 637차: 짠 문의 홈과 장부
  'doorview.ts far': '〃',
  'doorview.ts F(this.len(by))': '〃',
  'doorview.ts n(k.posts[0])': '수 도우미 — this.n(fmtNum)으로 적은 길이(단위는 줄의 크기와 머리에)',
  'doorview.ts n(k.posts[1])': '〃',
  'doorview.ts n(k.beams[0])': '〃',
  'doorview.ts n(k.beams[1])': '〃',
  'doorview.ts n(rail.long)': '〃',
  'doorview.ts n(rail.seen)': '〃',
  "doorview.ts k.pane.map(n).join(' × ')": '〃(알판의 폭 · 높이 · 두께)',
  'doorview.ts n(k.bite)': '〃',
  'doorview.ts n(k.deep)': '〃',
  'doorview.ts n(k.room ?? 0)': '〃',
  'backview.ts v': '〃(옮긴 거리)',
  'backview.ts F(`${fmtCount(holes[0])} → ${fmtCount(holes[1])}`)': '수 도우미 — fmtCount로 적은 둘',
  'rowview.ts F(far)': '〃',
  'rowview.ts far': '〃',
  'rowview.ts F(this.len(by))': '〃',
  'rowview.ts F(Math.abs(now - was) < 0.005 ? this.len(was) : `${this.n(was)} → ${this.len(now)}`)': '〃',
  'sizetext.ts far': '〃',
  'sizetext.ts len(by)': '〃',
  'sizetext.ts len(-by)': '〃',
  'sizetext.ts len(Math.abs(by))': '〃',
  'sizetext.ts n': '수 도우미 — fmtCount로 적은 것',
  'dropview.ts who': '글 — 파일의 부품 이름',
  'lightview.ts this.len(s.cut)': '수 도우미 — this.len(fmtNum)으로 적은 길이와 단위',
  'lightview.ts this.len(s.tape)': '〃',
  'stepview.ts F(say(w.through))': '글 — 부품의 번호들(목록 · 이름표와 같은 번호라 자리 나눔을 넣지 않는다)',
  'stepview.ts F(unitText(plan.unit!))': '글 — 가구의 번호와 이름',
  // 630차: 가전이 들어갈 자리
  'nicheview.ts F(this.long(f.of!))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'nicheview.ts F(this.long(f.without))': '〃',
  'nicheview.ts F(this.long(f.by))': '〃',
  'nicheview.ts this.long(f.by)': '〃',
  'nicheview.ts this.long(Math.max(0, f.by))': '〃',
  'nicheview.ts this.long(x.sag.mm)': '〃',
  'nicheview.ts this.long(VENT)': '〃',
  'nicheview.ts F(`${fmtNum(f.by, 1)}°`)': '수 도우미 — fmtNum',
  'nicheview.ts F(this.size([x.need[0], x.need[2], x.need[1]]))': '수 도우미 — fmtNum으로 적은 폭 × 높이 × 깊이',
  'nicheview.ts this.area(f.of! - f.by)': '수 도우미 — fmtNum으로 적은 넓이와 단위(this.area)',
  'nicheview.ts this.area(f.of!)': '〃',
  'nicheview.ts this.area(v.open)': '〃',
  "topview.ts own.map((k) => fmtCount(k + 1)).join(', ')": '번호 — 토막 번호들',
  'railview.ts F(fmtNum(OPEN, 0))': '수 도우미 — fmtNum',
  'railview.ts F(size(x.room))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.force(Math.max(0, x.press.back)))': '수 도우미 — fmtNum으로 적은 힘과 단위(this.force)',
  'railview.ts F(this.force(x.forces[0]))': '수 도우미 — fmtNum으로 적은 힘과 단위(this.force)',
  'railview.ts F(this.force(x.forces[1]))': '수 도우미 — fmtNum으로 적은 힘과 단위(this.force)',
  'railview.ts F(this.force(x.press.front))': '수 도우미 — fmtNum으로 적은 힘과 단위(this.force)',
  'railview.ts F(this.heavy(x.goods))': '수 도우미 — fmtNum으로 적은 무게와 단위(this.heavy)',
  'railview.ts F(this.heavy(x.load))': '수 도우미 — fmtNum으로 적은 무게와 단위(this.heavy)',
  'railview.ts F(this.heavy(x.rail.kg))': '수 도우미 — fmtNum으로 적은 무게와 단위(this.heavy)',
  'railview.ts F(this.heavy(x.self))': '수 도우미 — fmtNum으로 적은 무게와 단위(this.heavy)',
  'railview.ts F(this.inch ? `${fmtNum(x.sag.mm / 25.4, 3)} in` : `${fmtNum(x.sag.mm, 1)} mm`)': '수 도우미 — fmtNum',
  'railview.ts F(this.long(0 - by))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.long(by))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.long(x.behind!))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.long(x.depth))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.long(x.drawn))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.long(x.gaps![0]))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.long(x.gaps![1]))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.long(x.hit.at))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.long(x.open))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.long(x.rail.long! - x.box[1]))': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'railview.ts F(this.rail(x.holds))': '글자(사람이 적은 레일의 이름)와 길이(this.long)',
  'railview.ts F(this.rail(x.longest))': '글자(사람이 적은 레일의 이름)와 길이(this.long)',
  'railview.ts put(this.model!.irons.get(x.hit.to) ?? partsName(this.model!, this.list!, this.furn, [x.hit.to]))': '글자(부품의 이름)',
  'railview.ts put(this.spareText(x))': '틀 글 — 길이마다 this.long',
  'hingeview.ts F(this.force(x.pull))': '수 도우미 — fmtNum으로 적은 힘과 단위',
  'hingeview.ts F(this.heavy(x.grip + x.add))': '수 도우미 — fmtNum으로 적은 무게와 단위',
  'hingeview.ts F(this.lf(x.lf))': '수 도우미 — 〃(this.lf)',
  'hingeview.ts F(this.lf(x.share!))': '〃',
  'hingeview.ts F(this.long(q.over))': '수 도우미 — fmtNum으로 적은 길이와 단위(this.long)',
  'hingeview.ts F(this.long(x.arm!))': '〃',
  'hingeview.ts F(this.long(x.ends[0]))': '〃',
  'hingeview.ts F(this.long(x.ends[1]))': '〃',
  'hingeview.ts F(this.long(x.gap))': '〃',
  'hingeview.ts F(this.long(x.mid[0]))': '〃',
  'hingeview.ts F(this.long(x.mid[1]))': '〃',
  'hingeview.ts F(this.long(x.spots.at(-1)!.at - x.spots[0]!.at))': '〃',
  'hingeview.ts F(this.long(x.tall!))': '〃',
  "hingeview.ts F(x.more.map((s) => this.long(s)).join(', '))": '〃',
  'quoteview.ts put(coat)': '글자(도료의 이름)',
  'remakeview.ts F(this.span(spot.x, spot.dx))': '수 도우미 — fmtNum으로 적은 자리와 단위',
  'remakeview.ts F(size)': '수 도우미 — fmtNum으로 적은 길이 × 폭과 단위',
  'remakeview.ts F(this.area([seat.spare]))': '〃',
  // 621차: 다시 만들기와 재료비의 더 든 것
  'costview.ts F(mixText([nameText(mat)]))': '글자(재질의 이름)',
  'costview.ts F(this.money(more))': '수 도우미 — 돈의 글(money.ts)',
  'costview.ts F(this.money(total + more))': '〃',
  'remakeview.ts F(l.map((r) => this.area([r.length, r.width])).join(\', \'))': '수 도우미 — fmtNum으로 적은 길이 × 폭들',
  'remakeview.ts put(joinMixed(r.mats.map((m) => [nameText(m)]), \' / \'))': '글자(재질의 이름)',
  'remakeview.ts this.area([...cut.size, r.size[2]], 2)': '수 도우미 — fmtNum으로 적은 길이 × 폭 × 두께와 단위',
  'remakeview.ts this.area([...sized.size, r.size[2]], 2)': '〃',
  'remakeview.ts this.area([sheet.board.kerf])': '수 도우미 — fmtNum으로 적은 톱날 폭과 단위',
  'remakeview.ts this.area([spot.dx], 2)': '수 도우미 — fmtNum으로 적은 길이와 단위',
  'remakeview.ts this.area([spot.dy], 2)': '〃',
  'remakeview.ts this.area(r.size)': '수 도우미 — fmtNum으로 적은 길이 × 폭 × 두께와 단위',
  'stockview.ts F(mixText(this.count(x.kind, x.short)))': '〃',
  'stockview.ts F(mixText(this.units(x)))': '〃',
  'stockview.ts at(dims)': '수 도우미 — fmtNum을 감싼 두께나 단면과 단위',
  'stockview.ts at(size)': '〃',
  'stockview.ts n(x.have)': '수 도우미 — fmtCount나 길이를 감싼 수량',
  'stockview.ts n(x.held)': '〃',
  'stockview.ts n(x.over)': '〃',
  'stockview.ts n(x.pend)': '〃',
  'stockview.ts n(x.total)': '〃',
  'stockview.ts n(x.used)': '〃',
  'stockview.ts n(x.wait)': '〃',
  'stockview.ts n(x.want)': '〃',
  'stockview.ts total': '수 도우미 — moneyText를 감싼 금액',
  // 611차 나란한 문짝의 무늬 잇기: 묶음의 이름과 번호, 틈과 어긋남의 길이
  'matchview.ts F(nos)': '번호 — 부품 번호들',
  'matchview.ts F(this.next)': '글자(묶음의 이름 A, B …)',
  'matchview.ts F(x.name)': '〃',
  'matchview.ts n(along)': '수 도우미 — fmtNum을 감싼 길이(MatchView.len)',
  'matchview.ts n(by)': '〃',
  'matchview.ts n(gap)': '〃',
  'matchview.ts n(off)': '〃',
  'matchview.ts n(space)': '〃',
  'matchview.ts n(tape)': '〃',
  'matchview.ts this.len(t)': '〃',
  'matchview.ts this.len(w)': '〃',
  "matchview.ts this.unit === 'in' ? '0.4 in' : `${NEAR} mm`": '정해 둔 값 하나(권하는 틈의 한도)',
  'nestview.ts F(`${m.name} ${m.k}/${m.n}`)': '글자와 차례(「A 1/2」 — 한 묶음의 부품 수라 작다)',
  'nestview.ts F(name)': '글자(묶음의 이름)',
  'nestview.ts m2(-w.area)': '수 도우미 — fmtNum을 감싼 넓이',
  // 612차 원판을 켜는 차례
  'nestview.ts no': '원판의 번호(이름표의 「원판 3 걸음 7」 — 배치도의 번호와 같은 꼴)',
  'nestview.ts when[i]! + 1': '걸음의 번호(〃 — 배치도에 적은 번호와 같은 꼴)',
  'nestview.ts nameText(top)': FILE_TEXT,
  'nestview.ts first.no': '원판의 번호(〃)',
  'nestview.ts stack[0]!.no': '원판의 번호(〃)',
  'sawview.ts size': '수 도우미 — fmtNum을 감싼 가로 × 세로(areaText)',
  'sawview.ts fenceText(t, s)': '수 도우미 — fmtNum을 감싼 조기대의 치수',
  'sawview.ts set': '수 도우미 — fmtNum을 감싼 조기대의 치수(fenceText)',
  'sawview.ts t.len(s.long)': '수 도우미 — fmtNum을 감싼 켤 길이(nestview.ts sawLen)',
  'sawview.ts areaText(t, s.room)': '수 도우미 — fmtNum을 감싼 가로 × 세로',
  'sawview.ts t.far': '수 도우미 — fmtNum을 감싼 톱의 한계와 단위(nestview.ts told)',
  'sawview.ts t.len(SLIM)': '수 도우미 — fmtNum을 감싼 길이',
  // 613차 굳은 원판의 남는 토막과 철물 구멍의 틀: 길이는 모두 fmtNum을 감싼 것(setjob.ts sayFor · nestview.ts len)이다
  'nestview.ts this.len(size[0])': '수 도우미 — fmtNum을 감싼 길이',
  'setjob.ts n(d)': '수 도우미 — fmtNum을 감싼 길이(sayFor)',
  'setjob.ts n(depth)': '〃',
  'setjob.ts x': '〃(whereOf에서 먼저 적은 것)',
  'setjob.ts y': '〃',
  'setjob.ts z': '〃',
  'setjob.ts F(count)': '있는 구멍의 수 / 틀의 구멍의 수(「2/3」 — 나눗셈 꼴이라 셈 단위가 없다)',
  'setjob.ts n(u + f.edge)': '수 도우미 — fmtNum을 감싼 길이(sayFor)',
  'setjob.ts n(u)': '〃',
  'setjob.ts n(by)': '〃',
  'setjob.ts at(s.p)': '옮긴 글(whereOf)',
  'setjob.ts n(s.d)': '수 도우미 — fmtNum을 감싼 길이(sayFor)',
  'setjob.ts n(t.d)': '〃',
  'setjob.ts n(t.depth!)': '〃',
  'setjob.ts n(now)': '〃',
  'setjob.ts n(t.depth)': '〃',
  'setjob.ts n(Math.abs(a))': '〃',
  'setjob.ts n(Math.abs(b))': '〃',
  'setjob.ts n(Math.abs(c))': '〃',
  'setjob.ts n(Math.hypot(a, b, c))': '〃',
  'setsview.ts letterOf(k)': '틀의 처음 이름의 글자(A, B …)',
  'setsview.ts say.n(holes[0]!.u)': '수 도우미 — fmtNum을 감싼 길이(sayFor)',
  'setsview.ts say.n(u)': '〃',
  'setsview.ts put([name])': '옮긴 글(표의 머리 줄의 이름)',
  // 614차 크기를 바꾼 가구: 길이는 모두 fmtNum을 감싼 것(this.len)이다
  'resizeview.ts this.len(by)': '수 도우미 — fmtNum을 감싼 길이(this.len)',
  'resizeview.ts put([HEAD[col]])': '옮긴 글(표의 머리 줄의 이름)',
  'resizeview.ts high': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  // 619차 두께 바꾸기, 몰린 무게와 걸이, 작업장의 한 장과 합친 표시
  'checkjob.ts F(from)': '수 도우미 — fmtNum을 감싼 길이(checkAll n · fine · to)',
  'checkjob.ts F(force(down.v))': '수 도우미 — fmtNum을 감싼 무게와 힘, 배(mass · force · times)',
  'checkjob.ts F(force(pulled.v))': '수 도우미 — fmtNum을 감싼 무게와 힘, 배(mass · force · times)',
  'checkjob.ts F(mass(x.goods!))': '수 도우미 — fmtNum을 감싼 무게와 힘, 배(mass · force · times)',
  'checkjob.ts F(weight)': '수 도우미 — fmtNum을 감싼 무게와 힘, 배(mass · force · times)',
  'resizeview.ts this.len(0 - more)': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'resizeview.ts this.len(more)': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'resizeview.ts this.len(t)': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'resizeview.ts this.len(this.list!.rows[row]!.size[2])': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'resizeview.ts this.n(x.from)': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'shopview.ts F(noText(t.no))': '번호 — 이름표의 번호(묶지 않는다)',
  'shopview.ts F(noText(was))': '번호 — 이름표의 번호(묶지 않는다)',
  'shopview.ts F(now)': '번호 — 이름표의 번호(묶지 않는다)',
  'shopview.ts put(this.markText(mine))': '글 — 단계의 이름(옮긴 글이나 사람이 붙인 이름)',
  'shopview.ts put(this.markText(now))': '글 — 단계의 이름(옮긴 글이나 사람이 붙인 이름)',
  'shopview.ts put(this.markText(theirs))': '글 — 단계의 이름(옮긴 글이나 사람이 붙인 이름)',
  // 618차 처짐과 넘어짐, 옆 벽과 좌우 뒤집기, 기둥에서 따내기
  'checkjob.ts F(String(own.no))': '글 — 가구 번호(다른 자리의 「가구 {0}」과 같은 글이라 자리 나눔을 넣지 않는다)',
  'checkview.ts F(String(u.no))': '글 — 가구 번호(다른 자리의 「가구 {0}」과 같은 글이라 자리 나눔을 넣지 않는다)',
  'checkjob.ts F(`${fine(x.other)} ${unit}`)': '수 도우미 — fmtNum을 감싼 길이(checkAll n · fine · to)',
  'checkjob.ts F(`${n(x.back)} ${unit}`)': '수 도우미 — fmtNum을 감싼 길이(checkAll n · fine · to)',
  'checkjob.ts F(`${n(x.lying.size[0])} → ${n(wide[0])} ${unit}`)': '수 도우미 — fmtNum을 감싼 길이(checkAll n · fine · to)',
  'checkjob.ts F(`${n(x.lying.size[2])} → ${n(thick[0])} ${unit}`)': '수 도우미 — fmtNum을 감싼 길이(checkAll n · fine · to)',
  'checkjob.ts F(`${n(x.span)} ${unit}`)': '수 도우미 — fmtNum을 감싼 길이(checkAll n · fine · to)',
  'checkjob.ts F(fmtNum(x.span / x.sag, 0))': '수 도우미 — fmtNum을 감싼 길이(checkAll n · fine · to)',
  'checkjob.ts F(high)': '수 도우미 — fmtNum을 감싼 길이(checkAll n · fine · to)',
  'checkjob.ts F(to(mid))': '수 도우미 — fmtNum을 감싼 길이(checkAll n · fine · to)',
  'checkjob.ts F(to(thick[1]))': '수 도우미 — fmtNum을 감싼 길이(checkAll n · fine · to)',
  'checkjob.ts F(to(wide[1]))': '수 도우미 — fmtNum을 감싼 길이(checkAll n · fine · to)',
  'checkjob.ts F(force(plain.pull))': '수 도우미 — fmtNum을 감싼 무게와 힘, 배(mass · force · times)',
  'checkjob.ts F(force(pushed.pull))': '수 도우미 — fmtNum을 감싼 무게와 힘, 배(mass · force · times)',
  'checkjob.ts F(force(v.push!))': '수 도우미 — fmtNum을 감싼 무게와 힘, 배(mass · force · times)',
  'checkjob.ts F(mass(x.kg))': '수 도우미 — fmtNum을 감싼 무게와 힘, 배(mass · force · times)',
  'checkjob.ts F(times(p.plain))': '수 도우미 — fmtNum을 감싼 무게와 힘, 배(mass · force · times)',
  'checkjob.ts F(times(p.pushed))': '수 도우미 — fmtNum을 감싼 무게와 힘, 배(mass · force · times)',
  'checkjob.ts put(propped(x))': '글 — 받치는 변과 까닭의 이름(옮긴 글)',
  'fitview.ts F(this.len(a - b.u0))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'fitview.ts F(this.len(box.v1 - b.v0))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'fitview.ts F(this.n(e - a))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'runview.ts F(fmtNum(x.deg, 1))': '수 도우미 — 각(fmtNum)',
  'runview.ts F(l.map((x) => x || uiText(\'이름 없음\')).join(\', \'))': '글 — 철물의 이름(파일 글)',
  'runview.ts F(wall.name)': '글 — 잰 벽의 이름(사람이 붙인 글)',
  'runview.ts F(this.len(Math.abs(v)))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'runview.ts F(this.len(Math.max(0, x.gap + x.by)))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'runview.ts F(this.len(x.by))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'runview.ts F(this.len(x.gap))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'runview.ts F(this.len(z1 - wall.tall))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'runview.ts F(this.n(from + a))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'runview.ts F(this.n(from + f.from))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  // 617차 귀의 필러와 우리 장으로 벽 채우기
  'drawview.ts deg': '수 도우미 — 부르는 쪽의 fmtNum(각)',
  'fitview.ts F(fmtNum(got.deg, 1))': '수 도우미 — 각(fmtNum)',
  'fitview.ts F(this.len(gap))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'fitview.ts this.len(this.thick)': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'runview.ts F(this.len(to - b.x - b.w))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'runview.ts F(this.n(a.x - from))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'runview.ts F(this.n(c.lim[0].lo))': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  'runview.ts by': '수 도우미 — 받은 단위로 적은 길이(this.len · this.n)',
  // 616차 선반 구멍 줄(만들기 전 점검)과 현장 벽에 맞추기
  'checkjob.ts n(edge - along(p))': '수 도우미 — 받은 단위로 적은 길이(sizeText)',
  'checkjob.ts fine(x.by)': '수 도우미 — 〃',
  'checkjob.ts off': '수 도우미 — 〃(fine)',
  'fitview.ts F(nos.join(\', \'))': '번호 — 가구 번호(묶지 않는다)',
  'fitview.ts F(letterOf(x.wall))': '글자 — 벽의 이름(A · B)',
  'fitview.ts F(letterOf(this.here!.wall))': '글자 — 〃',
  // 629차: 함께 맞추는 벽 — 벽의 이름, 귀의 각(fmtNum), 가구의 뒤와 벽 사이, 모자란 폭, 배부름이 다른 만큼
  'fitview.ts F(letterOf(this.world!.walls[k]!.wall))': '글자 — 〃',
  'fitview.ts deg(own[0]!)': '수 도우미 — 각(fmtNum)',
  'fitview.ts deg(v!)': '수 도우미 — 각(fmtNum)',
  'fitview.ts this.len(by)': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts this.len(left)': '수 도우미 — 〃',
  'fitview.ts this.len(right)': '수 도우미 — 〃',
  'fitview.ts this.len(room.short.by)': '수 도우미 — 〃',
  // 629차: 마주 대어 앉힌 짝의 번호(한 묶음에 열둘까지)
  'nestview.ts m.name.slice(1)': '번호 — 짝의 차례(묶지 않는다)',
  'fitview.ts a': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts b': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts c': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts d': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts by': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts put(at(s.at![0]!))': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts put(at(s.at![1]!))': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts F(known(left[0]))': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts F(known(left[1]))': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts F(known(right[0]))': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts F(known(right[1]))': '수 도우미 — 받은 단위로 적은 길이(this.len)',
  'fitview.ts this.len(0 - grow)': '수 도우미 — 〃',
  'fitview.ts this.len(0 - x.by)': '수 도우미 — 〃',
  'fitview.ts this.len(REACH)': '수 도우미 — 〃',
  'fitview.ts this.len(a0 - box.u0)': '수 도우미 — 〃',
  'fitview.ts this.len(a0 - box.v0)': '수 도우미 — 〃',
  'fitview.ts this.len(a1 - a0)': '수 도우미 — 〃',
  'fitview.ts this.len(grow)': '수 도우미 — 〃',
  'fitview.ts this.len(most)': '수 도우미 — 〃',
  'fitview.ts this.len(r.slack!)': '수 도우미 — 〃',
  'fitview.ts this.len(r.slack)': '수 도우미 — 〃',
  'fitview.ts this.len(s.bend.at)': '수 도우미 — 〃',
  'fitview.ts this.len(s.bend.by)': '수 도우미 — 〃',
  'fitview.ts this.len(s.high)': '수 도우미 — 〃',
  'fitview.ts this.len(s.low)': '수 도우미 — 〃',
  'fitview.ts this.len(x.by)': '수 도우미 — 〃',
  'fitview.ts this.len(x.thick)': '수 도우미 — 〃',
  'fitview.ts this.len(x.z)': '수 도우미 — 〃',
  'fitview.ts this.len(z0 - box.z0)': '수 도우미 — 〃',
  // 615차 마감 바꿔 보기와 제안서
  'finishview.ts k + 1': '한도 아래 셈 수 — 안의 번호(12까지)',
  'finishview.ts this.at + 1': '한도 아래 셈 수 — 안의 번호(12까지)',
  'proposalview.ts k + 1': '한도 아래 셈 수 — 그림의 방향의 번호(여섯까지)',
  'proposalview.ts F(a!)': '수 도우미 — 받은 단위로 적은 길이(sizeText)',
  'proposalview.ts F(b!)': '수 도우미 — 〃',
  'proposalview.ts F(c!)': '수 도우미 — 〃',
  'proposalview.ts F(money(by))': '수 도우미 — 금액을 화면 언어의 꼴로(money.ts moneyText)',
  'proposalview.ts F(money(-by))': '수 도우미 — 〃',
  'poolview.ts F(name)': '글자(현장과 묶음의 이름 「가·A」)',
  // 608차 설치도: 벽의 글자와 번호, 길이(this.n · this.long · this.area는 fmtNum을 감싼 sizeText)
  // 609차 작업 묶음에 넣을 설치도의 축척, 여러 현장: 두께와 재단 크기(this.size는 fmtNum을 감쌈), 가구 번호들, 원판 값의 합(moneyText)
  'installview.ts scaleName(lay.scale, comma)': '수 도우미 — 축척(scaleName이 언어의 소수점으로)',
  'pool.ts no': '번호 — 가구 번호',
  'poolview.ts F(money(sum.total))': '수 도우미 — moneyText를 감싼 금액',
  "poolview.ts F(units.join(', '))": '번호 — 가구 번호들',
  "poolview.ts joinMixed(mats.map((x) => [nameText(x)]), ', ')": '글 — 재질의 이름들',
  'poolview.ts this.size([...(part.cut as number[]), part.size[2]])': '수 도우미 — fmtNum을 감싼 세 치수와 단위',
  'poolview.ts this.size([thick])': '〃',
  'installview.ts F(letterOf(k))': '글자(벽의 이름 A, B …)',
  'installview.ts F(letterOf(s.wall))': '〃',
  "installview.ts F(nos.join(', '))": '번호 — 가구 번호들',
  'installview.ts this.area([a, b])': '수 도우미 — fmtNum을 감싼 두 치수와 단위',
  'installview.ts this.long(e.tight)': '수 도우미 — fmtNum을 감싼 길이와 단위',
  'installview.ts this.long(from.at)': '〃',
  'installview.ts this.long(s.box.v1)': '〃',
  'installview.ts this.long(up)': '〃',
  'installview.ts this.n(s.box.z0 - z)': '〃',
  'installview.ts v': '〃 — 부르는 쪽이 적은 것',
  // 606차 묶음의 무게의 합과, 정사각 판의 변의 길이
  'loadview.ts F(`${fmtNum(kg, 1)} ${this.mass}`)': '수 도우미 — fmtNum으로 적은 무게와 단위',
  'order.ts l': '수 도우미 — 부르는 쪽이 화면 언어의 꼴로 적은 길이(orderview.ts len)',
  'order.ts w': '수 도우미 — 〃',
  // 605차 견적서
  'quotepaper.ts F(`${priceTyped(x.price, lang)}%`)': '수 도우미 — 비율을 화면 언어의 꼴로(money.ts priceTyped)',
  'quotepaper.ts F(`${priceTyped(x.rate || \'0\', x.lang)}%`)': '수 도우미 — 세율을 화면 언어의 꼴로(〃)',
  'quotepaper.ts F(`${x.size(size)} ${x.unit}`)': '수 도우미 — fmtNum으로 적은 폭 × 깊이 × 높이',
  'quotepaper.ts F(x.date)': '글 — toLocaleDateString으로 적은 날짜',
  'quotepaper.ts F(x.no)': '글 — 사람이 적은 견적 번호',
  'quotepaper.ts F(x.until)': '글 — 사람이 적은 유효 기간',
  'quotepaper.ts money(x.sum.net - all.cost - all.labor)': '수 도우미 — 금액을 화면 언어의 꼴로(money.ts moneyText)',
  'quotepaper.ts money(x.sum.net)': '수 도우미 — 〃',
  'quotepaper.ts money(x.sum.total)': '수 도우미 — 〃',
  'quoteview.ts F(String(k[0].no))': '글 — 가구 번호(다른 자리의 「가구 {0}」과 같은 글이라 자리 나눔을 넣지 않는다)',
  'quoteview.ts F(part(rules.gain))': '수 도우미 — 비율을 화면 언어의 꼴로(money.ts priceTyped)',
  'quoteview.ts F(priceTyped(rules.wage || \'0\', lang))': '수 도우미 — 품값을 화면 언어의 꼴로(〃)',
  'quoteview.ts F(this.kept.no)': '글 — 사람이 적은 견적 번호',
  'quoteview.ts F(this.money(q.net))': '수 도우미 — 금액을 화면 언어의 꼴로(money.ts moneyText)',
  'quoteview.ts F(this.money(q.tax))': '수 도우미 — 〃',
  'quoteview.ts F(this.money(q.total))': '수 도우미 — 〃',
  'quoteview.ts F(x.nos.join(\', \'))': '글 — 가구 번호들',
  // 604차 만들기 전 점검: n과 fine은 모두 fmtNum을 감싼 길이(checkAll)
  'checkjob.ts fine(near.gap)': '수 도우미 — fmtNum을 감싼 가장 가까운 것까지의 거리(checkAll fine)',
  'checkjob.ts fine(left)': '수 도우미 — fmtNum을 감싼 경첩이 남긴 두께(〃)',
  'checkjob.ts fine(-left)': '수 도우미 — fmtNum을 감싼 경첩이 나온 거리(〃)',
  'checkjob.ts fine(over!)': '수 도우미 — fmtNum을 감싼 겹친 두께와 높이(〃)',
  'checkjob.ts fine(f.left)': '수 도우미 — fmtNum을 감싼 구멍에 남은 거리(〃)',
  'checkjob.ts fine(t)': '수 도우미 — fmtNum을 감싼 판의 두께(〃)',
  'checkjob.ts fine(x.like!)': '수 도우미 — fmtNum을 감싼 견준 두께(〃)',
  'checkjob.ts n(hit.at)': '수 도우미 — fmtNum을 감싼 서랍이 나온 거리(checkAll n)',
  'checkjob.ts n(c.size)': '수 도우미 — fmtNum을 감싼 구멍의 지름과 홈의 폭(〃)',
  'checkjob.ts n(f.at[0])': '수 도우미 — fmtNum을 감싼 구멍의 자리(〃)',
  'checkjob.ts n(f.at[1])': '수 도우미 — fmtNum을 감싼 구멍의 자리(〃)',
  'checkjob.ts n(x.long)': '수 도우미 — fmtNum을 감싼 각재의 길이(〃)',
  'checkjob.ts n(x.room)': '수 도우미 — fmtNum을 감싼 원재의 길이(〃)',
  'checkjob.ts area(x.size)': '수 도우미 — fmtNum으로 적은 길이 × 폭(checkAll area)',
  'checkjob.ts area(x.room)': '수 도우미 — fmtNum으로 적은 길이 × 폭(checkAll area)',
  'checkjob.ts F(String(unit_.no))': '글 — 가구 번호(〃 — 607차 미닫이와 접는 문의 폭과 틈의 줄)',
  'checkview.ts F(String(x.unit.no))': '글 — 가구 번호(다른 자리의 「가구 {0}」과 같은 글이라 자리 나눔을 넣지 않는다)',
  // 603차 조립 설명서
  'stepview.ts name': '글 — 따로 맞춘 묶음의 글자(A · B)',
  'stepview.ts F(leg.pack)': '글 — 따로 맞춘 묶음의 글자(A · B)',
  "stepview.ts F(leg.id.split('-')[1]!)": '글 — 단계의 번호(그림과 단추에 적은 번호와 같은 글이라 자리 나눔을 넣지 않는다)',
  // 601차
  "shopview.ts [...sawn.size, r.size[2]].map(fine).join(' × ')": '수 도우미 — fmtNum으로 적은 재단 길이 × 폭 × 두께(ShopView.size fine)',
  'nestview.ts said': '수 도우미 — fmtNum으로 적은 길이 × 폭(NestView.area n)',
  "platesview.ts r.size.map(n).join(' × ')": '수 도우미 — fmtNum을 감싼 길이 × 폭 × 두께(plateDetails n)',
  // 590차: 치수 도면의 전체 크기·돈 각·축척
  'sizeview.ts F(w!)': '수 도우미 — fmtNum을 감싼 길이(sizeText)',
  'sizeview.ts F(deep!)': '수 도우미 — fmtNum을 감싼 길이(sizeText)',
  'sizeview.ts F(tall!)': '수 도우미 — fmtNum을 감싼 길이(sizeText)',
  // 592차: 가구를 부르는 글
  'keepview.ts x.no': '글 — 가구 번호(사람이 칸에 친 번호와 같은 글이라 자리 나눔을 넣지 않는다)',
  'owners.ts F(String(u.no))': '글 — 가구 번호(〃)',
  "owners.ts F(nos.join(', '))": '글 — 가구 번호(〃)',
  "owners.ts F(k.map((u) => u.no).join(', '))": '글 — 가구 번호(사람이 칸에 친 번호와 같은 글이라 자리 나눔을 넣지 않는다)',
  // 591차: 적지 못한 안쪽 치수와 그 자리
  'sizeview.ts F(said)': '수 도우미 — fmtNum을 감싼 길이(sizeText)',
  'sizeview.ts n(a)': '수 도우미 — fmtNum을 감싼 길이(sizeText)',
  'sizeview.ts n(b)': '수 도우미 — fmtNum을 감싼 길이(sizeText)',
  'sizeview.ts n(from)': '수 도우미 — fmtNum을 감싼 길이(sizeText)',
  'sizeview.ts n(to)': '수 도우미 — fmtNum을 감싼 길이(sizeText)',
  'sizeview.ts deg': '수 도우미 — fmtNum으로 적은 각(notesOf)',
  // 600차
  'ordersample.ts F(short)': '글 — 업체 견본의 칸에 적힌 값 그대로(길면 앞만)',
  'sheetsview.ts scaleName(scale!, comma)': '축척 꼴 「1:10」(printscale.ts scaleName)',
  'sizeview.ts scaleName(s.scale, comma)': '축척 꼴 「1:10」(printscale.ts scaleName)',
  'sizeview.ts scaleName(o.sheet.scale, comma)': '축척 꼴 「1:10」(printscale.ts scaleName)',
  // 589차: 인쇄한 그림에 없는 번호들
  "apartview.ts F(o.missing.join(', '))": '글 — 부품 번호(목록·DXF·이름표의 번호와 같은 글이라 자리 나눔을 넣지 않는다)',
  "platesview.ts [...cut.size, r.size[2]].map(fine).join(' × ')": '수 도우미 — fmtNum을 감싼 재단 길이 × 폭 × 두께(plateDetails fine)',
  'platetext.ts n(s.len)': '수 도우미 — 받은 n으로 적은 구간의 길이(rimSaid)',
  'platetext.ts n(inner)': '수 도우미 — 받은 n으로 적은 구멍 둘레(rimSaid)',
  'platetext.ts k': '수 도우미 — fmtCount로 적은 변의 수(rimSaid)',
  'platetext.ts sum': '수 도우미 — 받은 n으로 적은 길이의 합(rimSaid)',
  'platetext.ts nameText(x.mat)': FILE_TEXT,
  'platetext.ts nameText(mat)': FILE_TEXT,
  'platetext.ts long': '수 도우미 — 받은 n으로 적은 홈의 길이(slotTexts)',
  // 570차: 홈의 둥근 쪽, 다시 쓸 만한 토막의 기준
  'platetext.ts end': '글 — 둥근 쪽의 끝 이름(slotTexts)',
  'nestview.ts short': '상수 — 토막의 짧은 쪽 기준(OFFCUT 100 mm · 4 in, 1,000 아래)과 단위',
  'nestview.ts long': '상수 — 토막의 긴 쪽 기준(OFFCUT 300 mm · 12 in, 1,000 아래)과 단위',
  // 571차: 붙는 자리의 구멍 크기(받은 n으로 — 세부는 fmtNum, CSV는 다른 칸과 같은 num)
  'joinview.ts n(m.d)': '수 도우미 — 받은 n으로 적은 지름이나 폭(joinDetails mouth)',
  'joinview.ts n(m.len)': '수 도우미 — 받은 n으로 적은 길이(joinDetails mouth)',
  // 573차: 뾰족한 끝·접시 자리·홈의 단면, 장부의 여유(받은 n으로 — 화면은 fmtNum, CSV는 다른 칸과 같은 num)
  'platetext.ts across': '수 도우미 — 받은 n으로 적은 지름과 접시 자리(boreWide)',
  'platetext.ts wide': '수 도우미 — 받은 n으로 적은 홈의 폭과 단면(slotWide)',
  'platetext.ts n(sink.d)': '수 도우미 — 받은 n으로 적은 접시 자리의 입구 지름(boreWide)',
  'platetext.ts n(tip.depth)': '수 도우미 — 받은 n으로 적은 뾰족한 끝까지의 깊이(boreDeep)',
  'platetext.ts n(foot)': '수 도우미 — 받은 n으로 적은 홈 바닥의 폭(slotWide)',
  'platetext.ts n(neck)': '수 도우미 — 받은 n으로 적은 T홈의 목의 깊이(slotWide)',
  'platetext.ts n(hole)': '수 도우미 — 받은 n으로 적은 구멍 지름(carveTexts)',
  'platetext.ts sinkDeep(x, n)': '수 도우미 — 받은 n으로 적은 접시 자리의 깊이(carveTexts)',
  'platetext.ts n(len)': '수 도우미 — 받은 n으로 적은 홈의 길이(carveTexts)',
  'platetext.ts slotWide(wide, shape, n)': '수 도우미 — 받은 n으로 적은 홈의 폭과 단면(carveTexts)',
  // 577차: 재단한 판에서의 값(m = 받은 수 꼴)
  "platetext.ts put(joinMixed(l.map((x) => [put(x)]), ', '))": '수 도우미 — 저마다 옮긴 마디를 이은 글(sawn)',
  'platetext.ts by.n(now!.len!)': '수 도우미 — 받은 n으로 적은 홈의 길이(carveTexts)',
  'platetext.ts m(own.d)': '수 도우미 — 받은 m으로 적은 지름(boreTexts)',
  'platetext.ts boreWide(own.d, own.sink, m)': '수 도우미 — 받은 m으로 적은 지름과 접시 자리(boreTexts)',
  'platetext.ts boreDeep(own, m)': '수 도우미 — 받은 m으로 적은 깊이(boreTexts)',
  'platetext.ts ats(now)': '수 도우미 — 받은 m으로 적은 자리들(boreTexts·slotTexts)',
  'platetext.ts wide(own)': '수 도우미 — 받은 m으로 적은 홈의 폭과 단면(slotTexts)',
  'platetext.ts deep(own)': '수 도우미 — 받은 m으로 적은 홈의 깊이(slotTexts)',
  'platetext.ts m(own.z)': '수 도우미 — 받은 m으로 적은 앞면에서의 거리(slotTexts)',
  'versusview.ts across': '수 도우미 — 받은 n으로 적은 지름과 접시 자리(workName)',
  'versusview.ts deeper': '수 도우미 — 받은 n으로 적은 깊이와 뾰족한 끝(workName)',
  'versusview.ts n(hole)': '수 도우미 — 받은 n으로 적은 구멍 지름(workName)',
  'versusview.ts sinkDeep({ ...w, depth }, n)': '수 도우미 — 받은 n으로 적은 접시 자리의 깊이(workName)',
  'versusview.ts slotWide(wide, shape, n)': '수 도우미 — 받은 n으로 적은 넓은 면 홈의 폭과 단면(workName)',
  'versusview.ts slotWide(wide, shape, n, corner)': '수 도우미 — 받은 n으로 적은 홈의 폭과 단면(workName)',
  'joinview.ts boreWide(m.d, m.sink, n)': '수 도우미 — 받은 n으로 적은 지름과 접시 자리(joinDetails mouth)',
  'joinview.ts w': '수 도우미 — 받은 n으로 적은 장부의 폭 쪽 여유(joinDetails sides)',
  'joinview.ts t': '수 도우미 — 받은 n으로 적은 장부의 두께 쪽 여유(joinDetails sides)',
  'joinview.ts d': '수 도우미 — 받은 n으로 적은 장부의 깊이 쪽 여유(joinDetails sides)',
  'joinview.ts d!': '수 도우미 — 받은 n으로 적은 장부의 깊이 쪽 여유(joinDetails sides)',
  'joinview.ts sides(room, (v) => v < 0)': '글 — 모자란 쪽들(joinDetails sides)',
  'joinview.ts n(r[0])': '수 도우미 — 받은 n으로 적은 장부의 모퉁이 반지름(joinDetails tenon)',
  'joinview.ts n(r[1])': '수 도우미 — 받은 n으로 적은 장부의 모퉁이 반지름(joinDetails tenon)',
  'joinview.ts n(tip)': '수 도우미 — 받은 n으로 적은 좁아진 끝의 길이(joinDetails tenon)',
  'joinview.ts fine(both)': '수 도우미 — 받은 n으로 적은 두 끝을 더한 깊이의 여유(joinDetails tenon)',
  'joinview.ts fine(j.by)': '수 도우미 — 받은 n으로 적은 모퉁이의 겹친 길이(joinDetails dug)',
  'joinview.ts n(j.r)': '수 도우미 — 받은 n으로 적은 자리의 모퉁이 반지름(joinDetails dug)',
  'joinview.ts sides(over, (v) => v > 0)': '글 — 겹친 쪽들(joinDetails sides)',
  'joinview.ts sides(room, () => true)': '글 — 여유가 있는 쪽들(joinDetails sides)',
  'joinview.ts fine(up!)': '수 도우미 — 받은 n으로 적은 어깨가 뜬 거리(joinDetails tenon)',
  // 576차: 서로 파여 물린 자리(받은 n으로 — 가장 작은 것과 큰 것은 joinDetails ends)
  'joinview.ts v': '수 도우미 — 받은 n으로 적은 옆 여유나 어깨까지의 거리(joinDetails ends)',
  'joinview.ts v!': '수 도우미 — 받은 n으로 적은 어깨까지의 거리(joinDetails ends)',
  'joinview.ts spare': '글 — 여유가 있는 쪽들(joinDetails beside · sides)',
  'joinview.ts spare!': '글 — 모자란 옆(joinDetails beside)',
  'joinview.ts past!': '글 — 겹친 옆(joinDetails beside)',
  'joinview.ts lack': '글 — 모자란 쪽들(joinDetails sides)',
  'joinview.ts off': '글 — 턱의 벽과 바닥에 겹친 쪽들(joinDetails sides)',
  'joinview.ts left': '수 도우미 — 받은 n으로 적은 어깨까지의 거리(joinDetails lapped)',
  'joinview.ts wall': '수 도우미 — 받은 n으로 적은 턱의 벽까지의 거리(joinDetails lapped)',
  'joinview.ts floor': '수 도우미 — 받은 n으로 적은 턱의 바닥까지의 거리(joinDetails lapped)',
  'joinview.ts fine(Math.abs(a))': '수 도우미 — 받은 n으로 적은 입구 쪽의 여유(joinDetails dove)',
  'joinview.ts fine(Math.abs(b))': '수 도우미 — 받은 n으로 적은 바닥 쪽의 여유(joinDetails dove)',
  'joinview.ts fine(Math.abs(deep))': '수 도우미 — 받은 n으로 적은 깊이의 여유(joinDetails dove)',
  'joinview.ts sides([least, null, deep], (v) => v < 0)': '글 — 모자란 쪽들(joinDetails dove)',
  'joinview.ts fine(over!)': '수 도우미 — 받은 n으로 적은 벽을 넘은 거리(joinDetails dove)',
  'joinview.ts n(neck)': '수 도우미 — 받은 n으로 적은 혀의 목의 폭(joinDetails dove)',
  'joinview.ts n(end)': '수 도우미 — 받은 n으로 적은 혀의 끝의 폭(joinDetails dove)',
  'joinview.ts n(high)': '수 도우미 — 받은 n으로 적은 혀가 든 깊이(joinDetails dove)',
  // 579차: 각재
  // 586차 가공 합계: 크기는 받은 n으로(화면은 fmtNum, CSV는 다른 칸과 같은 num), 나머지는 platetext.ts의 글 도우미
  'worksum.ts n(d!)': '수 도우미 — 받은 n으로 적은 지름(sunk)',
  'worksum.ts n(own!)': '수 도우미 — 받은 n으로 적은 구멍의 지름(sunk)',
  'worksum.ts n(l!)': '수 도우미 — 받은 n으로 적은 길이(slot · odd)',
  'worksum.ts n(w!)': '수 도우미 — 받은 n으로 적은 폭(odd)',
  'worksum.ts n(a!)': '수 도우미 — 받은 n으로 적은 장부의 폭(barItems)',
  'worksum.ts n(b!)': '수 도우미 — 받은 n으로 적은 장부의 두께(barItems)',
  'worksum.ts n(c!)': '수 도우미 — 받은 n으로 적은 장부의 길이(barItems)',
  'worksum.ts num(t!)': '수 도우미 — 받은 n으로 적은 판의 두께(workSums around)',
  'worksum.ts boreWide(v!, sink && { d: mouth!, angle: sink.angle }, n)': '글 — 받은 n으로 적은 지름 · 폭 · 깊이(platetext.ts의 도우미)',
  'worksum.ts slotWide(w!, own, n, corner && { ...corner, r: r! })': '글 — 받은 n으로 적은 지름 · 폭 · 깊이(platetext.ts의 도우미)',
  'worksum.ts through ? deepSaid(deep!, true, n) : runDeep(deep!, own, n)': '글 — 받은 n으로 적은 지름 · 폭 · 깊이(platetext.ts의 도우미)',
  'worksum.ts full ? put(mix`${n(w!)}(면의 폭 모두)`) : slotWide(w!, undefined, n, corner && { ...corner, r: r! })': '글 — 받은 n으로 적은 지름 · 폭 · 깊이(platetext.ts의 도우미)',
  'worksum.ts deepSaid(deep!, !!through, n)': '글 — 받은 n으로 적은 지름 · 폭 · 깊이(platetext.ts의 도우미)',
  'worksum.ts runText(l)': '부품 번호 — 줄의 차례(목록과 같이 천 단위 없음)',
  'worksum.ts runText(l.slice(0, most))': '부품 번호 — 줄의 차례(목록과 같이 천 단위 없음)',
  'worksview.ts n(x.len)': '수 도우미 — fmtNum을 감싼 길이의 합(WorksView.render n)',
  'barview.ts this.len(size[0])': '수 도우미 — fmtNum을 감싼 단면의 폭(what)',
  "barview.ts joinMixed(mats.map((x) => [nameText(x)]), ', ')": FILE_TEXT,
  'barview.ts this.len(rows[row]!.size[0])': '수 도우미 — fmtNum을 감싼 길이(overs)',
  'barview.ts this.len(x.left)': '수 도우미 — fmtNum을 감싼 남는 길이(stockParts)',
  // 581차: 가진 토막 · 배치도의 쪽 · 인쇄의 머리
  'barview.ts F(uiText(WAYS[to]))': '글 — 배치도에서 본 짧은 쪽(cutSaid)',
  'barview.ts OFFCUT[this.unit][1]': '정해 둔 값 300(mm) · 12(in) — 천 단위 없음(notes)',
  'barview.ts this.len(s.high)': '수 도우미 — fmtNum을 감싼 단면의 변(stockName)',
  'barview.ts this.len(kerf)': '수 도우미 — fmtNum을 감싼 톱날 폭(sheet)',
  // 582차: 원재의 길이가 여럿
  "barview.ts list.map((v) => this.len(v)).join('; ')": '수 도우미 — fmtNum을 감싼 살 수 있는 길이들(lens)',
  'barview.ts this.len(x.buy.long)': '수 도우미 — fmtNum을 감싼 사는 길이의 합(sums)',
  'barview.ts this.len(wholeOf(x, 0))': '수 도우미 — fmtNum을 감싼 토막이나 새 원재, 남은 부품의 길이(stockName)',
  // 598차 남은 각재에서 쓰는 데와 줄어든 길이, 재료비의 줄에 적는 원재의 길이. 금액은 money.ts가 화면 언어의 꼴로 적고 파일 글처럼 끼운다
  'barview.ts n(at![0])': '수 도우미 — 받은 n으로 적은 자리(partSaid — 화면은 fmtNum, CSV는 다른 칸과 같은 num)',
  'barview.ts this.len(a - b)': '수 도우미 — fmtNum을 감싼 줄어든 길이(savedSaid)',
  'barview.ts this.len(b)': '수 도우미 — fmtNum을 감싼 사는 길이의 합(savedSaid)',
  'barview.ts this.len(long)': '수 도우미 — fmtNum을 감싼 원재의 길이(usage)',
  'costview.ts v': '금액 — moneyText(money.ts)로 적은 글(SHARES)',
  'costview.ts F(this.money(sum.total))': '금액 — moneyText(〃)',
  "costview.ts moneyText(1n, currency, 'en')": '금액 — 가장 작은 단위 하나(〃)',
  'costview.ts F(priceText(shop, this.book.currency, this.lang))': '금액 — priceText(〃)',
  'platetext.ts n(corner.r)': '수 도우미 — 받은 n으로 적은 모퉁이의 반지름(slotWide)',
  'platetext.ts boreWide(d, sink, n)': '수 도우미 — 받은 n으로 적은 지름과 접시 자리(barSize)',
  'platetext.ts sinkDeep({ ...w, depth }, n)': '수 도우미 — 받은 n으로 적은 접시 자리의 깊이(barSize)',
  'platetext.ts n(wide)': '수 도우미 — 받은 n으로 적은 장부의 폭(barSize)',
  'platetext.ts n(thick)': '수 도우미 — 받은 n으로 적은 장부의 두께(barSize)',
  'platetext.ts a': '수 도우미 — 받은 n으로 적은 자리들(barSeat)',
  'platetext.ts b': '수 도우미 — 받은 n으로 적은 자리(barSeat)',
  'platetext.ts faceName(w.short ?? 2)': '글 — 짧은 쪽의 면 이름(barTexts)',
  // 585차: 끝이 둥글거나 서로 만난 V홈과 접는 선
  'platetext.ts n(shape.fold)': '수 도우미 — 받은 n으로 적은 접는 선의 남은 두께(runDeep)',
  'platetext.ts runLong(len, shape, n)': '수 도우미 — 받은 n으로 적은 넓은 면 홈의 길이와 끝의 꼴(carveTexts · barSize)',
  'platetext.ts runDeep(depth, shape, n)': '수 도우미 — 받은 n으로 적은 넓은 면 홈의 깊이(carveTexts)',
  "platetext.ts kind === 'groove' ? runDeep(depth, shape, n) : deep": '수 도우미 — 받은 n으로 적은 깊이(barSize)',
  'versusview.ts runLong(len, shape, n)': '수 도우미 — 받은 n으로 적은 넓은 면 홈의 길이와 끝의 꼴(workName)',
  'versusview.ts runDeep(depth, shape, n)': '수 도우미 — 받은 n으로 적은 넓은 면 홈의 깊이(workName)',
  'platetext.ts put(w.tipped === 1 ? low : high)': '글 — 둥근 쪽의 끝 이름(barTexts)',
  // 580차: 거리가 달라진 구멍·홈
  'endsview.ts n(x.gap)': '수 도우미 — 받은 n으로 적은 줄의 간격(endTexts)',
  // 588차: 부품의 줄의 넓은 면 가공과 가공 도면 — 길이는 모두 fmtNum을 감싼 n
  'platetext.ts n(depth)': '수 도우미 — 받은 n으로 적은 깊이(millTexts)',
  'platetext.ts by.n(now.d!)': '수 도우미 — 받은 n으로 적은 재단한 판에서의 지름(millTexts)',
  'platetext.ts by.n(now.len!)': '수 도우미 — 받은 n으로 적은 재단한 판에서의 길이(millTexts)',
  'platetext.ts by.n(now.wide!)': '수 도우미 — 받은 n으로 적은 재단한 판에서의 폭(millTexts)',
  "platetext.ts put(joinMixed(bits.map((x) => [put(x)]), ', '))": '수 도우미 — 저마다 옮긴 마디를 이은 글(millTexts)',
  'drawlay.ts n(to)': '수 도우미 — 받은 n으로 적은 끝 자리(stretch)',
  'drawlay.ts stepText((to - from) / (count - 1), count, n, per)': '수 도우미 — fmtNum으로 적은 간격(stepText)',
  'drawview.ts n(box![1][0])': '수 도우미 — fmtNum을 감싼 자리(drawingPage n)',
  'drawview.ts n(box![1][1])': '수 도우미 — fmtNum을 감싼 자리(drawingPage n)',
  "drawview.ts rest.depths.map(n).join(', ')": '수 도우미 — fmtNum을 감싼 깊이(drawingPage n)',
  'drawview.ts scaleName(scale, comma)': '글 — 축척(1:10 — printscale.ts)',
  'drawview.ts n(corners.d)': '수 도우미 — fmtNum을 감싼 지름(drawingPage n)',
  'drawview.ts n(round)': '수 도우미 — fmtNum을 감싼 반지름(drawingPage n)',
  "drawview.ts joinMixed(r.mats.map((x) => [nameText(x)]), ', ')": FILE_TEXT,
  'drawview.ts area(r.size)': '수 도우미 — fmtNum을 감싼 길이 × 폭 × 두께(drawingPage area)',
  'drawview.ts area([...sized.size, r.size[2]])': '수 도우미 — fmtNum을 감싼 재단 길이 × 폭 × 두께(drawingPage area)',
  // 562차: 주석·장면의 이름과 세부, 저장한 윤곽의 크기
  'compareview.ts name': FILE_TEXT,
  "compareview.ts r.value.map((v) => `${n(v)} ${unit}`).join(' → ')": '수 도우미 — fmtNum을 감싼 길이 둘(rowDetails n)',
  "compareview.ts orNone(r.text[0], '없음')": FILE_TEXT,
  'compareview.ts tagList(r.seen)': FILE_TEXT,
  'compareview.ts tagList(r.unseen)': FILE_TEXT,
  'exportmesh.ts size[0]': '수 도우미 — fmtNum으로 적은 크기(outlineLines)',
  'compareview.ts F(r.rename![0])': FILE_TEXT,
  'compareview.ts F(r.rename![1])': FILE_TEXT,
  'compareview.ts nameText(r.rename?.[1] ?? r.name)': FILE_TEXT,
  "compareview.ts orNone(r.mat[0], '기본 재질')": FILE_TEXT,
  "compareview.ts orNone(r.tag[0], '태그 없음')": FILE_TEXT,
  "compareview.ts orNone(r.rename[0], '(이름 없음)')": FILE_TEXT,
  "compareview.ts orNone(r.tex[0], '없음')": FILE_TEXT,
  "compareview.ts orNone(x.tex[0], '없음')": FILE_TEXT,
  'compareview.ts F(r.def)': FILE_TEXT,
  'compareview.ts r.units[0]': '글 — 단위 이름',
  'compareview.ts r.units[1]': '글 — 단위 이름',
  'compareview.ts namePath(r.path)': FILE_TEXT,
  'doc.ts coord': '글 — 좌표 단위 이름',
  'compareview.ts opacityText(r.alpha[0])': '작은 수 — 불투명도 %(0~100)',
  'compareview.ts x.color[0]': '글 — 색(#rrggbb)',
  'compareview.ts opacityText(x.alpha[0])': '작은 수 — 불투명도 %(0~100)',
  'doc.ts opacityText(m.color[3])': '작은 수 — 불투명도 %(0~100)',
  'doc.ts nameText(name)': FILE_TEXT,
  'doc.ts fileText(r.tag)': FILE_TEXT,
  'doc.ts namePath(nodePathNames(d, t.parent[i]!))': FILE_TEXT,
  'doc.ts fileText(tag)': FILE_TEXT,
  'doc.ts nameText(m.name)': FILE_TEXT,
  'doc.ts fileText(sel.name)': FILE_TEXT,
  'doc.ts fileText(e.tag)': FILE_TEXT,
  'format.ts r % 60': '작은 수 — 분 뒤 초(60 아래)',
  'infotab.ts t.listedDepth + 1': DEPTH,
  'infotab.ts t.listedDepth': DEPTH,
  'infotab.ts t.splitDepth': DEPTH,
  'measure.ts n': '한도 아래 셈 수 — 끌어온 점(코어 TRACK_MAX)',
  'measure.ts points': GUIDES,
  'measure.ts lines': GUIDES,
  'measure.ts points + lines': GUIDES,
  'pages.ts index + 1': '이름 — 이름 없는 장면 「장면 n」(SketchUp 「Scene n」 꼴 이름이라 자릿수 구분 없음)',
  'panel.ts i + 1': '이름 — 이름 없는 단면 「단면 n」',
  'panel.ts MAX_FILE_SECTIONS': '한도 값 — 한 번에 쓰는 파일 단면(MAX_SECTION_PLANES)',
  'panel.ts name': FILE_TEXT,
  'units.ts precisionOf(d.lengthPrecision, 0)': '작은 수 — 소수 자리(6 아래)',
  'units.ts precisionOf(d.lengthPrecision, 2)': '작은 수 — 소수 자리(6 아래)',
  'vcb.ts p': GUIDES,
  'vcb.ts l': GUIDES,
  'vcb.ts n': GUIDES,
};
/** 표의 「한도 아래 셈 수」가 기대는 한도 — 1,000 아래라 셈 수 꼴과 보이는 글이 같다 */
const LIMITS: [limit: number, what: string][] = [
  [MEASURE_LOG_LIMIT, '최근 측정 기록 칸 수'],
  [TRACK_MAX, '끌어온 점'],
  [MAX_GUIDE_POINTS + MAX_GUIDE_LINES, '안내점 + 안내선'],
  [MAX_SECTION_PLANES, '한 번에 쓰는 파일 단면'],
];

describe('356차 (1) 소스: 한글 낱말 뒤 템플릿 자리의 수 꼴', () => {
  it('수 도우미를 비킨 자리는 판정 표 그대로 · 한도는 1,000 아래 · 상태 막대 경고 수는 fmtCount', () => {
    const slots = readdirSync(APP)
      .filter((f) => f.endsWith('.ts'))
      .sort()
      .flatMap((file) =>
        codeLines(readFileSync(resolve(APP, file), 'utf8')).flatMap((line, i) =>
          [...line.matchAll(SLOT)].map((m) => ({ at: `${file}:${i + 1}`, expr: m[1]!.trim(), key: `${file} ${m[1]!.trim()}` })),
        ),
      );
    const raw = slots.filter((s) => !GROUPED.test(s.expr));
    const fresh = raw.filter((s) => !(s.key in RAW)).map((s) => `${s.at} ${s.expr} — 새 자리(수 도우미로 바꾸거나 판정과 함께 표에)`);
    expect(fresh, fresh.join('\n')).toEqual([]);
    expect([...new Set(raw.map((s) => s.key))].sort(), '표에만 남은 자리는 표에서 지운다').toEqual(Object.keys(RAW).sort());
    for (const [limit, what] of LIMITS) expect(limit, what).toBeLessThan(1000);
    expect(slots.filter((s) => s.key === 'app.ts fmtCount(w)').map((s) => s.at), '상태 막대 경고 수').toHaveLength(1);
    // 셈이 비지 않는 대조(356차: 자리 98 — 수 도우미 61, 505차 58: 잘림 글 셋 — 줄인 열쇠·사전 수, 재질 「처음 2,000개만」 — 을 없앰, 506차 56: 「처음 N개만」(정의 표·장면)·「처음 4,000줄만」을 없앰,
    // 518차 55: 재질 고르기 한 줄 설명의 「면 n」을 재질 탭 줄과 같은 materialCount(fmtCount 자리 — 이미 셈)로, 527차 54: 너무 큰 파일 글 「이 뷰어는 {크기}까지 엽니다」를 뺌 — 크기로 거절하지 않음),
    // 558차 50: 태그·구성 줄의 「면 n」 넷을 shapeCount(doc.ts — 면이 없으면 「모서리 n」, 같은 fmtCount)로 모음
    expect(slots.length - raw.length).toBeGreaterThanOrEqual(50);
  });
});

// ───────────────────────── (2) 실제 앱 ─────────────────────────

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  panel: Panel;
  els: { stMain: HTMLElement; stWarn: HTMLElement; stSel: HTMLElement };
  refreshStatus(): void;
}

/** 셈 수 도우미가 내는 꼴(언어와 상관없이 천 단위 쉼표 — 236차) */
const FACES = '1,234,567';
const EDGES = '2,500';
const WARNS = '1,008';
/** 「-0」·「-0.000」(뒤에 0 아닌 숫자가 없는 음의 영) */
const MINUS_ZERO = /(?<![\d.,])[-−]0(?:[.,]0+)?(?![.,]?\d)/;
/** 지수 꼴 */
const EXPONENT = /\d(?:[.,]\d+)?e[-+]?\d/i;
/** 자릿수 구분 없는 네 자리 넘는 수(소수·쉼표 묶음의 한 마디가 아닌 것) */
const UNGROUPED = /(?<![\d.,])\d{4,}(?![\d.,])/;
/** 줄자 거리(장면 단위 inch 1234.5678 = 31358.02212 mm)의 모형 단위 글 — 단위마다 소수 자리가 그 정밀도 */
const LENGTHS: [units: UnitsDisplay, text: string][] = [
  [DEFAULT_UNITS, '31358 mm'],
  [{ ...DEFAULT_UNITS, lengthUnit: 'm', lengthPrecision: 3 }, '31.358 m'],
  [{ ...DEFAULT_UNITS, lengthUnit: 'inch', lengthPrecision: 2 }, '1234.57"'],
];

/** 메모리에서 만든 문서: 천 넘는 셈 수·아주 작은 값·큰 값·-0.0004 꼴 */
function bigDoc(): SkpDoc {
  const d = rowDoc();
  Object.assign(d.info, { faces: 1_234_567, edges: 2500, definitions: 1000, instances: 999_999, triangles: 2_000_000, segments: 1001 });
  d.scene.warnings = ['w0', 'w1', 'w2'];
  d.scene.bounds = { min: [-0.0004, 1e-7, -1e-9], max: [1e21, 2.5e-7, 12.34] };
  const coreIssues = Array.from({ length: 1005 }, (): SceneIssue => ({ code: 'normals', action: 'fixed', kind: 'mesh', count: 1 }));
  const measure: MeasureToolResult = { kind: 'tape', a: [0, 0, 0], b: [1234.5678, -0.0004, 1e-7], distance: 1234.5678, dx: 1234.5678, dy: -0.0004, dz: 1e-7 };
  return Object.assign(d, { size: 1536 * 1024, ms: 1234, coreIssues, measure, panelTab: 'info' as const });
}

/** 보이는 글과 풀이 글(글 마디·title·aria-label·aria-valuetext) */
function shown(root: Element): string[] {
  const out: string[] = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.nodeValue?.trim() && !n.parentElement?.closest('script, style')) out.push(n.nodeValue);
  for (const el of root.querySelectorAll('[title], [aria-label], [aria-valuetext]'))
    for (const name of ['title', 'aria-label', 'aria-valuetext']) {
      const v = el.getAttribute(name);
      if (v) out.push(v);
    }
  return out;
}

/** 번역층을 기다린다: (lang이면 문서 언어가 그 언어가 된 뒤) DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초 */
async function settle(lang?: string): Promise<void> {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 4 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      quiet = (lang === undefined || document.documentElement.lang === lang) && !changed ? quiet + 1 : 0;
    }
  } finally {
    watch.disconnect();
  }
}

let a: Inner;
let root: HTMLElement;
let dispose: (() => void) | undefined;
const undo: (() => void)[] = [];

/** 화면 언어를 code로(언어 메뉴 — 이미 그 언어면 그대로) */
async function switchTo(code: 'ko' | 'en'): Promise<void> {
  if (document.documentElement.lang !== code) document.querySelector<HTMLButtonElement>(`.language-list [data-language="${code}"]`)!.click();
  await settle(code);
}

/** 문서를 보이고(상태 막대·패널 정보 탭·아래 띠) ①~⑤ 어긴 것 목록 */
async function check(code: 'ko' | 'en'): Promise<string[]> {
  await switchTo(code);
  const d = bigDoc();
  a.doc = d;
  a.panel.show(d);
  a.refreshStatus();
  await settle(code);
  const bad: string[] = [];
  const see = (ok: boolean, what: string): void => {
    if (!ok) bad.push(`${code}: ${what}`);
  };
  const st = { main: a.els.stMain.textContent ?? '', warn: a.els.stWarn.textContent ?? '', sel: a.els.stSel.textContent ?? '' };
  const panel = a.panel.el;
  const warnHead = panel.querySelector('ul.warns')?.closest('section')?.querySelector('h3')?.textContent ?? '';
  const counts = [...panel.querySelectorAll('dd.v')].map((el) => el.textContent ?? '').filter((t) => /^[\d,]+$/.test(t));
  const foot = a.panel.foot.textContent ?? '';
  // ① 같은 값 같은 글: 경고 수(상태 막대 ↔ 정보 탭 경고 칸 머리)·면·모서리 수(상태 막대 ↔ 정보 탭 모형 통계)·줄자 거리(상태 막대 ↔ 아래 띠)
  see(!a.els.stWarn.hidden && st.warn.includes(WARNS), `① 상태 막대 경고 「${st.warn}」에 ${WARNS} 없음`);
  see(warnHead.includes(WARNS), `① 정보 탭 경고 칸 머리 「${warnHead}」에 ${WARNS} 없음`);
  for (const n of [FACES, EDGES]) {
    see(st.main.includes(n), `① 상태 막대 「${st.main}」에 ${n} 없음`);
    see(counts.includes(n), `① 정보 탭 모형 통계 ${JSON.stringify(counts)}에 ${n} 없음`);
  }
  see(st.sel.includes(LENGTHS[0]![1]) && foot.includes(LENGTHS[0]![1]), `① 줄자 거리 — 상태 막대 「${st.sel}」·아래 띠 「${foot}」에 ${LENGTHS[0]![1]}`);
  // ②·③ 앱 뿌리 전체(상태 막대·패널·띠·말풍선·aria)
  for (const t of shown(root)) {
    see(!MINUS_ZERO.test(t), `② 「-0」: ${t.slice(0, 120)}`);
    see(!EXPONENT.test(t), `③ 지수 꼴: ${t.slice(0, 120)}`);
  }
  // ④ 한 화면(상태 막대·정보 탭 칸 머리·셈 수 줄) 안 셈 수는 모두 자릿수 구분 꼴
  const heads = [...panel.querySelectorAll('section.psec > h3')].map((el) => el.textContent ?? '');
  for (const t of [st.main, a.els.stMain.title, st.warn, ...heads, ...counts]) see(!UNGROUPED.test(t), `④ 자릿수 구분 없는 셈 수: ${t.slice(0, 120)}`);
  // ⑤ 단위를 바꾸면 줄자 거리 자릿수가 그 단위 정밀도(상태 막대·아래 띠 같은 글)
  for (const [units, text] of LENGTHS) {
    d.units = units;
    a.refreshStatus();
    a.panel.refreshSelection();
    await settle(code);
    const sel = a.els.stSel.textContent ?? '';
    const ft = a.panel.foot.textContent ?? '';
    see(sel.includes(text) && ft.includes(text), `⑤ ${units.lengthUnit}·소수 ${units.lengthPrecision}: 상태 막대 「${sel}」·아래 띠 「${ft}」에 ${text}`);
    see(!MINUS_ZERO.test(ft) && !EXPONENT.test(ft), `⑤ ${units.lengthUnit}: 아래 띠 축 성분 「${ft}」에 「-0」·지수 꼴`);
  }
  return bad;
}

describe('356차 (2) 실제 앱 — 천 넘는 셈 수·아주 작은·큰 값·-0.0004를 보인 상태 막대·정보 탭·아래 띠', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·속성 사전 칸·그림 저장)을 미리(ci-guard 5 — 맨 위 곁효과 없음)
    await loadPanelTabs();
    await import('../../src/app/attrview');
    await import('../../src/app/exporter');
    if (typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {};
      undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
    }
    const u = URL as unknown as Record<string, unknown>;
    const saved = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = (): string => 'blob:r356/1';
    u.revokeObjectURL = (): void => undefined;
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
    history.replaceState(null, '', '/opencad-skp/');
    root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const s = new SkpViewerApp(root);
    s.mount();
    a = s as unknown as Inner;
    dispose = await installLocalization(root);
    await settle('ko');
  });
  afterAll(() => {
    dispose?.();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
  });

  it('한국어: ① 같은 값 같은 글 · ② 「-0」 0 · ③ 지수 꼴 0 · ④ 셈 수 자릿수 구분 꼴 하나 · ⑤ 길이 자릿수 = 모형 단위 정밀도', async () => {
    const bad = await check('ko');
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('영어(사전 틀 「Warning {0}」 등에 같은 수 글): ①~⑤ 같음', async () => {
    const bad = await check('en');
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
