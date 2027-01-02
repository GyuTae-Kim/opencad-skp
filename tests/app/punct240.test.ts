// @vitest-environment jsdom
/**
 * 240차: 코드가 화면 글을 이어 붙이는 문장부호(WCAG 3.1.2 — 중국어·일본어 화면에서 그 묶음의 사전 다수 꼴과 갈리는지).
 * 번역층(사이트 키트 translate)은 통째·틀 열쇠가 아니면 「 · 」·「 | 」·「 — 」·줄 바꿈으로 조각내 조각만 옮기고 가름 글자는 그대로 두며,
 * 앱이 미리 옮긴 조각을 코드 글자로 이어 번역층 밖 칸에 넣은 글도 코드 글자 그대로다. 그 가운데 묶음 다수 꼴과 갈리던 셋을 틀 열쇠로 옮겼다
 * (중국어 쌍점 — 상태 줄·측정 띠·가상 커서 알림 칸 묶음은 「：」, 232차):
 * 상태 막대 고른 것 칸(「고른 것」·「: 」·설명 세 마디 → 틀 「고른 것: {0}」 — i18n.ts frameNodes), 측정 도구 가상 커서 자리 글(`${tip}: ${at}` → 틀 KEY_AT_TEXT — measure.ts keyAtText),
 * 고르기 도구 가상 커서 후보 글(코어 기본 틀 '{0}: {1}' → KEY_AT_TEXT의 좌표 꼴 자리를 점 글로 둔 틀 — keypick.ts keyCandidateText).
 * 이 시험: 소스에서 이어 붙이는 줄(grep 꼴 — 소스 글로)이 감사 표(AUDIT — 파일마다 조각·판정) 밖에서 새로 생기면 실패, 고친 셋이 다섯 언어에서 묶음 다수 꼴이고 한국어 글은 그대로,
 * 새 열쇠 둘이 화면 번역층이 옮기는 다른 글을 바꾸지 않음. 앱 틀은 그리지 않는다(statustitle181 꼴 — 함수와 앱 원문).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { KEY_SNAP_MESSAGES, formatKeySnapMessage, keySnapText, orderedText, pointText } from 'opencad-viewer3d/keysnap';
import { afterEach, describe, expect, it } from 'vitest';
import { catalogs, registerCatalog, sourceMessage, translate } from '../../site/i18n.mjs';
import { fileText, mix } from '../../src/app/filetext';
import { frameNodes, installLocalization, mixText } from '../../src/app/i18n';
import { keyCandidateText, keyPickMessageFn, keyPickMessages } from '../../src/app/keypick';
import { KEY_MEASURE_TEXT, keyAtText } from '../../src/app/measure';
import { KEY_AT_TEXT } from '../../src/app/units';

const SRC = resolve(__dirname, '../../src');
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');
/** 주석 줄과 줄 끝 주석을 뺀 줄(numform236 codeLines 꼴 — 줄 차례는 그대로) */
const codeLines = (text: string): string[] =>
  text.split('\n').map((l) => (/^\s*(?:\/\/|\/\*|\*)/.test(l) ? '' : l.replace(/(^|[\s;,){])\/\/(?!\/).*$/, '$1')));
/**
 * 이어 붙이는 꼴: 「: 」·「, 」·「 · 」·「 — 」·「 (」 바로 뒤에 `${`, `${…}` 바로 뒤에 그 글자, 그 글자만 든 따옴표 글(이음 마디·join 인자),
 * join 인자 「 · 」·「, 」·「 — 」·「 › 」·「  |  」·「 × 」·줄 바꿈
 */
const JOIN = /(?:: |, | · | — | \()\$\{|\$\{[^}]*\}(?:: |, | · | — | \()|(?:^|[(,=+?:] *)['"`](?:: |, | · | — | \(|\)| {2}\| {2})['"`]|join\(['"`](?: · |, | — | › | {2}\| {2}| × |\\n)['"`]\)/;

/**
 * 판정: dict — 한국어 원문을 이어 번역층·ui 조각에 두고 그 글이 사전 통째·틀 열쇠라 zh·ja 꼴은 사전 값이 정한다(코드 글자가 아니다),
 * same — 코드 가름 글자(「 · 」·「 — 」·「  |  」 — 번역층이 조각만 옮기거나 앱이 옮긴 조각을 잇는다)가 zh·ja 화면에도 그대로이고 그 묶음 사전 다수 꼴과 같다
 * (원문 「 · 」 72열쇠 가운데 ja 53·zh 69, 「 — 」 32 가운데 ja 25·zh 27이 값에 그대로 — 상태 줄·측정 띠·패널 줄·풍선 글),
 * num — 수·좌표·색·크기(수 꼴 — 236차, 화면 언어를 따르지 않음), file — 파일 글만 잇는다(이름·태그·설명·속성 값·판 번호 — 괄호 안 글자 갈래를 모름, 232차 「자리 값 ({0})」 둠과 같은 까닭),
 * code — 화면 글이 아니다(미디어 쿼리·CSS·조각내기·괄호 짝 셈·시험 도우미·줄 바꿈으로 줄 잇기).
 * 셋째 칸은 같은 조각이 든 줄 수(없으면 1).
 */
type Verdict = 'dict' | 'same' | 'num' | 'file' | 'code';
const AUDIT: Record<string, [snippet: string, verdict: Verdict, lines?: number][]> = {
  'app/annotations.ts': [
    ['`rgb(${b[0]}, ${b[1]}, ${b[2]})`', 'code'],
    ['const transform = `translate(', 'code'],
    // 553차: 치수선을 끊는 토막의 CSS 변수(자리·각도|길이)
    ['const cut = g ? `translate(', 'code'],
    // 554차: 토막을 메우는 색(CSS 색 글)
    ['out.push(a! < 255 ? `rgba(${R}, ${G}, ${B}, ', 'code'],
  ],
  'app/app.ts': [
    ['const NARROW_MQ = `(max-width: ${', 'code'],
    ['phoneQuery = media(`${NARROW_MQ}, (pointer: coarse) and', 'code'],
    ['bandQuery = media(`${NARROW_MQ}, (pointer: coarse)`)', 'code'],
    ['`그리기: ${label}`', 'dict'],
    // 382차: 시각 글 칸(at)은 줄 앞에서 만들어 쥔다(바뀌는 때에 그 칸 글만 고쳐 씀 — recentclock382), 가름 「 · 」은 그대로
    ["formatBytes(e.size), ' · ', at)", 'same'],
    // 342차: 이름은 가둘 글이면 FSI…PDI로(isolateText — bidi342), 가름 글자는 그대로
    ['`최근 문서에서 지우기: ${isolateText(e.name)}`', 'dict'],
    // 497차: 지운 알림 글 — 파일 글 뒤 가름 「 — 」 + 되돌릴 시간 원문. 499차: 되돌리기 24시간으로 시간 글을 빼 파일 글만(497 전 꼴) — 이음 줄 0이라 표에서 뺌
    // 527차: 너무 큰 파일 글(「{0} — 이 뷰어는 {1}까지 엽니다.」)은 크기로 거절하지 않게 되어 줄째 뺌(앱·변환 쪽 둘 다)
    // 485차: 느린 받기의 받은 바이트 / 전체(사전 틀 「파일 받는 중 · {0} / {1}」 — 넷 모두)
    ['`파일 받는 중 · ${formatBytes(got)} / ${formatBytes(total)}`', 'dict'],
    ["uiText(measureLine(m, d.units, mm))).join('\\n')", 'code'],
    ["title: [name, pg.description].filter(Boolean).join('\\n')", 'file'],
    ['`앱 설정 · 테마: ${label}', 'dict'],
    ['`${stage} · ${pct}%`', 'same'],
    ['`${isolateText(d.name)} (${docLabel(d.info)})`', 'file'],
    ["`모서리 ${fmtCount(info.edges)}`].filter(Boolean).join(' · ')", 'dict'],
    ["e.stMain.textContent = parts.join('  |  ')", 'same'],
    ["e.stMain.title = parts.join(' · ')", 'same'],
    ["h('span', {}, sel), ' · ', h('span', { class: 'st-lock' }, lock)", 'same'],
    ["axes.split(' · ')", 'code'],
    // 508차: 꺼진 태그 이름들(파일 글)을 한 자리에 잇는다
    ["${fileText(off.join(', '))}", 'file'],
  ],
  'app/doc.ts': [
    ['`${model} · 좌표 ${coord}`', 'dict'],
    ['`${releaseName(info.version)} · ${info.version}`', 'file'],
    ["(m.name ?? '').split(' · ')", 'code'],
    // 545차: 숨긴·다시 보이는 형상의 그물 이름 「갈래 · 재질 · 태그」에서 재질만 꺼낸다(잇지 않음)
    ["m.name.slice(m.name.indexOf(' · ') + 3, -m.group.length - 3)", 'code'],
    ['`면 ${fmtCount(m.faces)} · ${back}`', 'dict'],
    ['mix` (${fileText(def)})`', 'file'],
    ['mix`컴포넌트 정의 ${fileText(sel.name)} · 놓인 수', 'dict'],
    // 518차: 고른 재질의 한 줄 설명 — 재질 이름(파일 글) 뒤에 재질 탭 줄과 같은 수 글(materialCount — 사전 글)
    ["${count ? ` · ${count}` : ''}", 'dict'],
    ["'모서리'} · 길이 ${formatLength(", 'dict'],
    ["formatLength(v * 25.4, d.units)).join(' × ')", 'num'],
    ['`RGB ${m.color.slice(0, 3)', 'num'],
    ['`${measureText(m, units, mmPerUnit)} (${axes})`', 'num'],
    ['`dx ${f(m.dx)} · dy ${f(m.dy)} · dz ${f(m.dz)}`', 'num'],
  ],
  'app/entity.ts': [
    ["names.join(' › ')", 'file'],
    ["attributeText(x)).join(', ')}]`", 'file'],
    // 547차: 크기 줄의 값과 풀이가 같은 이음 하나를 쓴다(어림이면 앞에 「≈ 」)
    ["(e.sizeLoose ? '≈ ' : '') + list.join(' × ')", 'num'],
    ["e.locked === true ? '잠김' : ''].filter(Boolean).join(' · ')", 'same'],
  ],
  // 264차: 인쇄 머리의 이름은 파일 글 묶음(span translate="no" — 방향 가둠) 뒤에 「 · 날짜」를 잇는다(가름 글자 그대로)
  'app/exporter.ts': [['` · ${new Date().toLocaleDateString(', 'same']],
  // 559차: 저장한 3D 파일의 요약과 크기(수·단위 — 요약 글은 rules.ts meshSummary가 사전으로)
  'app/exportmesh.ts': [
    ['`${meshSummary(file)} · ${formatBytes(f.size)}`', 'num'],
    // 562차: 저장한 윤곽의 셈(조각마다 사전)
    ['`호 ${fmtCount(o.arcs)}개`] : [])].join(', 'dict'],
    ['`실제 크기 ${size[0]} × ${size[1]} ${', 'dict'],
  ],
  'app/filetext.ts': [["sep = ' · '", 'same']],
  'app/format.ts': [
    ['`${fmtNum(p[0], digits)}, ${fmtNum(p[1], digits)}, ${fmtNum(p[2], digits)}`', 'num'],
    ['`rgb(${ch(c[0])}, ${ch(c[1])}, ${ch(c[2])})`', 'num'],
  ],
  'app/i18n.ts': [['(lock ? ` · ${uiText(lock)}`', 'same']],
  'app/infotab.ts': [
    ['`${info.version} (${releaseName(info.version)})`', 'file'],
    ["d.classifications.join(' · ')", 'file'],
    ["[loc.city, loc.country].filter((x) => x && x !== 'N/A').join(', ')", 'file'],
    ['`${sh.light ??', 'num'],
    // 401차: 해 방위 글을 placetext.ts sunAzimuthText로(반올림해 360이면 0°) — 가름 「 · 」는 그대로
    ['`${fmtNum(sun.elevation, 1)}° · ${sunAzimuthText(sun.azimuth)}`', 'num'],
    ["fmtPt(a, 3)).join(' · ')", 'num'],
    ["title: [name, pg.description].filter(Boolean).join('\\n')", 'file'],
    ['hint(`그룹 ${fmtCount(groups)} · 컴포넌트 ${fmtCount(comps)}. 누르면', 'dict'],
    // 342차: 덧글의 이름마다 가둔다(isolateText — bidi342), 가름 글자는 그대로
    ["r.kind !== 'loose' ? r.tag : null].filter(Boolean).map((x) => isolateText(x!)).join(' · ')", 'file'],
    ['`그룹 ${fmtCount(groups)} · 컴포넌트 ${fmtCount(comps)}${images', 'dict'],
    ["hint(notes.join('\\n'))", 'code'],
    ["const sub = [def && def !== name ? def : null, tag].filter(Boolean).map((x) => isolateText(x!)).join(' · ')", 'file', 2],
    ['${path ? ` — ${path}`', 'same'],
    // 556차: 찾은 까닭 줄(재질·설명·속성 이름표 + 파일 글)
    ["foundExcerpt(why.text, d.outlineQuery)].filter(Boolean).map((x) => isolateText(x!))].join(' · ')", 'same'],
    // 558차: 정의를 골랐을 때 재질 이름들(이름마다 가둠 — uiName)
    ["r.materials!.map((x) => uiName(x)).join(' · ')", 'file'],
    // 542차: 나무가 없는 파일의 줄(outlineRow)도 나무 줄(nodeRow)과 같은 풀이 — 둘
    ["${sub ? ` (${sub})` : ''} — ${uiText(", 'same', 2],
  ],
  'app/joystick.ts': [['`translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`', 'code']],
  'app/keypick.ts': [["parts.indexOf(' · ')", 'code']],
  'app/launch.ts': [['mix`열 파일 주소를 읽지 못했습니다: ${fileText(open)}`', 'dict']],
  'app/measure.ts': [
    ['`${GUIDE_KEY_NAMES[key]}: ${guide ?', 'dict'],
    ["[label, value].filter((s) => !!s).join(' · ')", 'same'],
    ['`${at} · 길이를 치면 그 거리에 · Esc 취소`', 'dict'],
    ['`${LOCK_HINTS[lock]} · ${LOCK_NONE_HINT}`', 'same'],
    ['`${hint} · ${t}`', 'same'],
    ['`${t} · ${GUIDE_DELETE_KEY_HINT}`', 'same'],
    ['b.title = `${t} (Delete)`', 'dict'],
    ['const at = `X ${xyz[0]}, Y ${xyz[1]}, Z ${xyz[2]}`', 'num'],
  ],
  'app/panel.ts': [
    ['`면 ${fmtCount(faces)} · 선분 ${fmtCount(segments)}`', 'dict'],
    ['mix`${name}: 그릴 것이 없는 태그`', 'dict'],
    ['mix`선 종류: ${F(t.lineStyle)} — 이 태그의', 'dict'],
    ['mix`태그 폴더 ${name} — 숨기면', 'dict'],
    ['mix`무늬 그림: ${F(', 'dict'],
    ['mix`${nameText(m.name)} — 누르면 이 재질의 면을 강조합니다`', 'dict'],
  ],
  // 561차: 앞 판과 견주기 — 바뀐 값 글(통째·틀 열쇠), 좌표·축척(수), 「무엇이」 조각 잇기
  'app/compareview.ts': [
    ['out.push([`옮긴 거리 ${', 'dict'],
    ['out.push([`돌린 각 ${', 'dict'],
    // 562차: 장면에서 새로 보이거나 숨긴 태그 이름들(파일 글)
    ["const tagList = (l: readonly string[]): FileText => F(l.map((t) => t || uiText('태그 없음')).join(', '));", 'same'],
    ["`${s.map(n).join(' × ')} ${unit}`", 'num'],
    ["text(whatTexts(x).map(uiText).join(' · ')),", 'dict'],
    [".join(' · '),", 'dict'],
    ['`단위 설정이 다릅니다(앞 판 ${', 'dict'],
    ["{ class: 'cmp-what' }, whatTexts(x).join(' · ')", 'same'],
    ["h('b', {}, whatTexts(x).map(uiText).join(' · '))", 'dict'],
    // 564차: 켜진 단면의 이름들(파일 글), 그리기 축 원점(수)
    ["if (key === 'cut') return F((v as string[]).map((x) => x || uiText('(이름 없음)')).join(', ')", 'file'],
    ["if (key === 'origin') return F(`(${(v as number[]).map(n).join(', ')}) ${unit}`);", 'num'],
  ],
  // 563차: 판 부품 목록 — 이름·재질·태그 잇기(파일 글), 크기(수), 세부(틀 열쇠), CSV 비고(조각마다 사전)
  'app/platesview.ts': [
    ["joinMixed(l.map((x) => [nameText(x)]), ', ');", 'file'],
    // 628차: 먼저 할 고침들의 이름(앱 글), 함께 고치는 것의 단추의 접근 이름(무엇: 무엇을)
    ['note: () => (rest(false).length ? mix`', 'same'],
    ['const btn = (label: string, k: Deed', 'same'],
    // 575차: 두께를 넣었으면 마감 크기와 재단 크기(저마다 틀 열쇠)
    ['...(cut ? [[`마감 ${r.size.map(n)', 'dict'],
    ['`홈 깊이 ${rest.depths', 'dict'],
    // 597차: 철물과 소품이라 뺀 부품의 셈(틀 열쇠)
    ['[`철물로 세어 뺀 부품 ${', 'dict'],
    // 591차: 비고의 글은 작업 묶음의 부품표와 나눠 써 platetext.ts rowNotes로 옮김
    ["text(rowNotes(r, cut && 'why' in cut ? cut.why : null).join(' · '))", 'dict'],
    ['`실제 크기 ${w} × ${t} ${', 'dict'],
    // 564차: 옆면 구멍(566차: 홈도) — 자리들을 잇는 부호(세부는 「, 」, CSV는 「 / 」)와 세부 한 마디(틀 열쇠), CSV 칸(마디마다 사전)
    // 566차: 옆면 홈(567차 끝이 둥근 홈·569차 한쪽 끝만 둥근 홈·570차 바닥이 둥근 홈도), 573차: 넓은 면 가공도 같음
    // 577차: 세부의 부호는 그대로(재단한 판의 자리를 받는 칸을 더함), CSV 칸은 마감과 재단이 한 함수로 마디를 잇는다
    ["boreTexts(r, r.bores ?? [], n, unit, ', ', by(sides?.bores))", 'num'],
    ["slotTexts(r, r.slots ?? [], n, unit, ', ', by(sides?.slots))", 'num'],
    ["text(l.map(mixText).join(' · '))", 'dict'],
    // 579차: 각재의 가공의 CSV 칸(마디마다 사전)
    ["barTexts(r.works ?? [], len, unit, ' / ').map(mixText).join(' · ')", 'dict'],
    // 574차: 옆면 재질의 변의 CSV 칸(마디마다 사전)
    ["rimTexts(r, edging, len, unit).map(mixText).join(' · ')", 'dict'],
  ],
  // 564차 옆면 구멍과 566·567·569·570차 옆면 홈의 세부 한 마디(틀 열쇠), 이름 잇기(파일 글) — 572차에 platesview.ts에서 옮김
  'app/platetext.ts': [
    ["const first = joinMixed(r.names.slice(0, 3).map((n) => [nameText(n)]), ', ');", 'file'],
    // 577차: 재단한 판에서의 자리를 받는 칸(by)을 더함
    // 588차: 자리들을 한꺼번에 적는 꼴도 받는다(Seats)
    ["n: (mm: number) => string, unit: string, sep: Seats = ', ', by?: Sawn<", 'num', 2],
    // 577차: 재단한 판에서 달라진 것들 — 저마다 옮긴 마디를 잇는 쉼표
    ["(재단한 판에서는 ${put(joinMixed(l.map((x) => [put(x)]), ', '))})`", 'dict'],
    ['앞면에서 ${n(z)}, 아래 끝에서 ${at} ${unit}`', 'dict'],
    ['앞면에서 ${n(z)}, 왼쪽 끝에서 ${at} ${unit}`', 'dict'],
    ['개: ${put(from)}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`', 'dict', 3],
    ['앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`', 'dict', 3],
    ['앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`', 'dict', 3],
    ['아래 끝에서 홈까지 ${at} ${unit}, 둥근 쪽은 ${end}`', 'dict'],
    ['왼쪽 끝에서 홈까지 ${at} ${unit}, 둥근 쪽은 ${end}`', 'dict'],
    // 573차: 뾰족한 끝·접시 자리·V홈·주먹장 홈·T홈(틀 열쇠)
    ['(입구는 접시 자리로 ${n(sink.d)}, ${fmtCount(sink.angle)}°)', 'dict'],
    ['(곧은 데까지, 뾰족한 끝까지는', 'dict'],
    ['(T홈, 속의 폭 ${n(foot)}, 속은 깊이', 'dict'],
    ['(V홈, 바닥의 폭 ${n(foot)}, 각', 'dict'],
    ['개: 지름 ${n(d)}, 깊이 ${boreDeep(', 'dict'],
    ['개: 입구 지름 ${n(d)}, 구멍 지름', 'dict'],
    ['개: 길이 ${runLong(len, shape, n)}, 폭 ${slotWide(', 'dict'],
    // 574차: 옆면 재질의 변 — 저마다 옮긴 마디를 잇는 쉼표, 재질과 변(틀 열쇠)
    ["part(mix`안쪽 구멍 둘레 ${n(inner)}`, false)] : [])], ', ');", 'dict'],
    ['mix`옆면 재질 ${nameText(x.mat)}: ${put(', 'dict'],
    ['mix`옆면 재질 ${nameText(mat)}: ${p} → ${q}`', 'dict'],
    // 579차: 각재의 가공 — 크기와 자리의 짝마다 한 틀(쉼표가 언어마다 다름), 면과 갈래마다 한 틀
    ['return mix`지름 ${boreWide(d, sink, n)}, 깊이', 'dict'],
    ['return mix`입구 지름 ${n(d)}, 구멍 지름', 'dict'],
    ['return mix`폭 ${n(wide)}, 두께', 'dict'],
    ['return mix`끝에서 끝까지, 폭 ${across}, 깊이', 'dict'],
    ['쪽 끝부터 길이 ${n(len)}, 폭 ${across}, 깊이', 'dict', 2],
    ['return mix`길이 ${runLong(len, shape, n)}, 폭 ${across}, 깊이', 'dict'],
    ['mix`${size}, ', 'dict', 11],
    ['mix`${put(line)}, 둥근 쪽은 ${', 'dict'],
    ["n: Num, unit: string, sep: Seats = ', '): Mixed[]", 'num'],
    // 588차: 넓은 면에 곧게 판 구멍과 홈(틀 열쇠), 재단한 판에서 달라진 것을 잇는 쉼표(저마다 옮긴 마디)
    ['개: 두른 네모의 길이 ${n(len)}, 폭 ${n(wide)} ${unit}`', 'dict'],
    ['관통 구멍 ${fmtCount(count)}개: 길이 ${long}, 폭 ${across} ${unit}`', 'dict'],
    ['막힌 구멍 ${fmtCount(count)}개: 지름 ${n(d)}, 깊이 ${n(depth)} ${unit}`', 'dict'],
    ['개: 두른 네모의 길이 ${n(len)}, 폭 ${n(wide)}, 깊이', 'dict'],
    ['홈 ${fmtCount(count)}개: 길이 ${long}, 폭 ${across}, 깊이 ${n(depth)} ${unit}`)', 'dict'],
    ['(재단한 판에서는 ${put(joinMixed(bits.map(', 'dict'],
    ['mix`${name} 장부: ${said} ${unit}`', 'dict'],
    ['${fmtCount(count)}개: ${said} ${unit}`', 'dict', 7],
    ['개 → ${fmtCount(now)}개: ${said} ${unit}`', 'dict', 8],
  ],
  // 574차: 도면층과 재질(파일 글) 잇기
  'app/edgeview.ts': [
    ["layers.map(([mat, layer]): Mixed => [`${layer} = `, nameText(mat)]), ', ')}`", 'file'],
    // 575차: DXF의 맨 위 글(재질은 파일 글, 두께는 수), DXF의 부품 글에 적는 길이 × 폭
    ['return [...this.layers().map(([mat, layer]) => `${layer} = ', 'file'],
    ['const area = (s: readonly number[]): string =>', 'num'],
    // 583차: 부품의 번호와 이름(파일 글), 옮겨 둔 변의 글과 단위
    ['const own = [...rows].slice(0, NAMED).map(', 'file'],
    [': 그 변 모두`)', 'dict'],
  ],
  // 572차: 두 판의 부품 견주기 — 구멍·홈의 크기와 달라진 것(틀 열쇠), 이름·재질 잇기(파일 글), 자리와 크기(수), CSV 칸(마디마다 사전)
  'app/versusview.ts': [
    ['깊이 ${deeper} ${unit} 옆면 구멍`', 'dict'],
    ['폭 ${slotWide(wide, shape, n, corner)}, 깊이 ${n(depth)} ${unit} ${app(round', 'dict'],
    // 573차: 넓은 면의 접시 자리와 홈
    ['° 접시 자리`', 'dict'],
    ['${unit} 넓은 면 홈`', 'dict'],
    ['깊이 ${n(depth)} ${unit} 끝이 둥근 홈`]', 'dict'],
    ['깊이 ${deeper} ${unit} 막힌 구멍`', 'dict'],
    ['깊이 ${n(depth)} ${unit} 네모나지 않은 홈`]', 'dict'],
    ['깊이 ${n(depth)} ${unit} 네모난 홈`]', 'dict'],
    ["digitsOf(per)), sep = ', ', edging = new Set<string>() } = o;", 'num'],
    ["r.size.map(n).join(' × ');", 'num'],
    ["${fmtCount(p.n)}개`)]), ', '));", 'file'],
    ['diffs: [mix`앞 판: ${side(', 'dict'],
    ["app('기본 재질'))), ', '));", 'file'],
    ['mix`더해진 구멍·홈 ${fmtCount(g.length)}개: ${name}`;', 'dict'],
    ['mix`더해진 구멍·홈 ${fmtCount(g.length)}개: ${name}, 왼쪽', 'dict'],
    // 579차: 각재의 가공도 같은 말로
    ['mix`더해진 것: ${put(m)}`', 'dict', 2],
    ['...barTexts(x.bar?.lost ?? [], n, unit, sep).map((m) => mix`없어진 것', 'dict'],
    ['mix`달라진 구멍·홈 ${fmtCount(g.length)}개: ${from} → ${to}`;', 'dict'],
    ['개: ${put(workName(w.spec, n, unit))}`', 'dict'],
    ['묶음, 모두 ${k}개`', 'dict'],
    ['지금 ${F(v.units[1])}). 길이는', 'dict'],
    // 580차: 거리를 살필 부품의 수(틀 열쇠)
    ['mix`구멍·홈의 거리를 살필 부품: ${fmtCount(look)}종`', 'dict'],
    ["l.map(mixText).join(' · '));", 'dict'],
    ["{ n: len, sep: ' · ', edging }", 'num'],
    ["h('p', {}, ...mixNodes(mix`앞 판: ${F(files[0])}`)", 'dict'],
    ["class: 'ver-file', 'data-i18n-skip': '' }, ...mixNodes(mix`앞 판:", 'dict'],
  ],
  // 580차: 크기가 바뀐 부품의 구멍·홈 — 저마다 옮긴 마디(끝과 거리, 규격)를 까닭마다의 틀에 끼우고, 지킨 수는 쉼표로 잇는다
  'app/endsview.ts': [
    ['mix`${put(what)}, ${fmtCount(x.row!)}개씩 간격', 'dict'],
    // 581차: 한 쌍의 간격 +1
    ['mix`${a}: ${b}, ', 'dict', 8],
    ["개)`)]] : [])), ', '));", 'dict'],
    ['mix`길이가 바뀌어도 자리를 지킨 것: ${l}`', 'dict'],
  ],
  // 571차: 붙는 자리의 구멍 크기와 짝(틀 열쇠), CSV의 세부 칸(마디마다 사전), 이름표의 재질(파일 글)
  'app/joinview.ts': [
    // 575차: 붙는 변의 엣지(재질은 파일 글, 틀 열쇠)
    ['mix`붙는 변에 엣지 ${nameText(mat)}: ${put(', 'dict'],
    ['[`폭 ${n(m.d)}, 길이 ${n(m.len)} ${unit}`]', 'dict'],
    ["${fine(g[0]!.by![0])}, ${side('짧은 쪽', axes[1])}", 'dict'],
    ['${put(pieceName(l, g[0]!.a ? a : b))}에만 있음`', 'dict'],
    [".map(mixText).join(' · ')", 'dict'],
    // 573차: 네모난 장부의 여유(틀 열쇠)
    ['`폭 ${w}, 두께 ${t}, 깊이 ${d}`', 'dict'],
    ['`두께 ${t}, 깊이 ${d}`', 'dict'],
    ['곳(${n(wide)} × ${n(thick)} ${of}): 겹침', 'dict'],
    // 578차: 네모나지 않은 장부 — 반지름, 좁아진 끝, 겹친 모퉁이와 여유(틀 열쇠)
    ['mix`${of}, 모퉁이 반지름 ${n(r[1])} ${unit}`', 'dict'],
    ['mix`${of}, 끝에서 ${n(tip)}', 'dict'],
    ['mix`${end}, 두 끝을 더한 깊이의 여유', 'dict'],
    ['mix`${end}, 자리의 모퉁이에 틈이 남음`', 'dict'],
    ['put(mix`${dug(jut)}, 여유', 'dict'],
    ['put(after ? mix`${unit}, 모퉁이', 'dict'],
    ["return what === 'big' ? mix`들어가지 않는 자리", 'dict'],
    // 576차: 서로 파여 물린 자리의 폭과 깊이, 여유(틀 열쇠)
    ['`폭 ${w}~${w1}, 깊이 ${d}~${d1}`', 'dict'],
    ['한쪽이 겹친 손가락 ${fmtCount(g.length)}개(${wideDeep(g)} ${unit}): 겹침 ${past!} ${unit}, 여유', 'dict'],
    ['${left} ${unit} 남음, 여유 ${spare}', 'dict'],
    ['${left} ${unit} 남음`;', 'dict'],
    ['어깨까지 ${left}, 벽까지 ${wall}, 바닥까지', 'dict'],
    ['${unit}): 벽까지 ${wall}, 바닥까지', 'dict'],
    ['한쪽이 겹친 자리 ${fmtCount(g.length)}곳(${wideDeep(g)} ${unit}): 겹침 ${past!} ${unit}, 여유', 'dict'],
    // 584차: 주먹장 혀의 크기와 여유(틀 열쇠)
    ['`입구 쪽 폭 ${fine(Math.abs(a))}, 바닥 쪽 폭', 'dict'],
    ['mix`주먹장 혀 ${fmtCount(g.length)}곳(목의 폭', 'dict'],
  ],
  // 588차: 가공 도면 — 자리의 수(X와 Y), 가운데 줄과 깊이(틀 열쇠), 재질과 부품의 이름(파일 글), 엣지의 이름과 날짜
  'app/drawlay.ts': [["return F(out.join(', '));", 'num']],
  'app/drawview.ts': [
    ['const area = (s: readonly number[]): string =>', 'num'],
    ['if (at) return [`X ${n(at[0])} · Y', 'num'],
    ['return k ? mix`X ${n(run.from[0])} · Y ${line}`', 'num'],
    ['mix`중심선 (${n(ends[0][0])}; ', 'dict'],
    ['`크기를 읽지 못한 홈의 깊이 ${rest.depths', 'dict'],
    ['`X ${n(q[0])} · Y ${n(q[1])}`', 'num'],
    ['mix`재질 ${joinMixed(r.mats.map(', 'file'],
    ['`${shown[i]} · `, ...m]', 'same'],
    ["...mixNodes(names(r)), ' · ',", 'file'],
    ['...mixNodes(this.site?.whose(rows[i]!.row) ?? [F(this.d.name)]), ` · ${date}`', 'same'],
    ['mix`구멍과 홈의 자리를 담지 않은 현장은', 'dict'],
  ],
  // 589차: 조립 그림의 인쇄 — 크기(수), 문서 이름과 날짜, 그림에 없는 번호(틀 열쇠)
  'app/apartview.ts': [
    ["names(r), `${r.size.map(n).join(' × ')} ${unit}`, fmtCount(count)]", 'num'],
    ['...mixNodes([F(o.d.name)]), ` · ${date}`', 'same'],
    ['const none = units ? mix`이 그림에 없는 가구 ${F(', 'dict'],
  ],
  // 592차: 가구를 부르는 글(「가구 2, 4 · 옷장 × 2」) — 번호는 틀 열쇠에, 이름과 곱은 파일 글과 수
  // 593차에 owners.ts로 옮김. 부품 여럿의 가구는 틀 열쇠 하나에 번호들
  'app/owners.ts': [
    ['export const kindName = (k: Kind): Mixed =>', 'dict'],
    ["return mixText(joinMixed([...(nos.length ? [mix`가구 ${F(nos.join(', '))}`]", 'dict'],
    // 609차: 모은 목록에서는 현장의 이름들(파일 글)
    ["return sites.map(unitText).join(', ');", 'file'],
  ],
  // 609차 여러 현장 함께 재단: 엣지의 도면층마다의 재질(파일 글), 현장의 이름에 이은 말(틀 열쇠), 크기의 세 수, 이름과 재질들, 인쇄한 날짜
  'app/poolview.ts': [
    // 627차: 가구마다의 답을 담지 않은 현장들
    ['...(none.length ? [h(', 'dict'],
    ['legend: () => at().tapes.map(', 'file'],
    // 620차: 두 기기의 모음을 합친 결과(현장의 이름들은 파일 글)
    ["l.map((x) => `${siteLetter(x.id)} ${x.site}`).join(', ');", 'file'],
    ['mix`새로 든 현장: ${', 'dict'],
    ['mix`두 기기에서 글자가 다른 현장입니다. 저쪽에서 뽑은 이름표의 글자와 다릅니다: ${', 'dict'],
    ['mix`한쪽에서 고친 파일로 바꿔 합치지 못한 현장입니다. 같은 파일로 바꾼 뒤 다시 합치세요: ${', 'dict'],
    ['mix`단계를 더할 자리가 없어 옮기지 못한 단계: ${', 'dict'],
    ['mix`${F(same.site)}: 이미 모은 파일이라', 'dict'],
    ['mix`${F(site)}: 고친 파일로 바꿨습니다`', 'dict'],
    ["1 + Math.ceil(Math.log10(per)))).join(' × ')} ${name}`", 'num'],
    ['joinMixed([[`두께 ${this.size([thick])}`], mats.length ? mix`재질 ${', 'dict'],
    ["mix`가구 ${F(units.join(', '))}`", 'dict'],
    ['mix`읽는 중: ${F(busy)}`', 'dict'],
    ['mix`${F(ask.next.file)}: 이미 모은 현장 「${', 'dict'],
    ['mix`${F(job.site)}: ${fmtCount(job.sets)}벌`', 'dict'],
    ['mix`${F(job.site)}: 뺐습니다`', 'dict'],
    ['`같은 판인지 고르기 · ${fmtCount(open)}가지 확인 필요`', 'dict'],
    ["`${uiText('여러 현장 함께 재단')} · ${date}`", 'same'],
    ["job.rows[x.row]!.names.map((s) => [nameText(s)]), ', ')", 'file'],
    // 610차: 철물의 재질들, 셈에 들지 않은 현장들(틀 열쇠 둘에 끼운 파일 글)
    ['say: joinMixed([[nameText(g.name)], [F(this.size(g.size))]', 'dict'],
    ["const names = (l: readonly Job[]): Mixed => joinMixed(l.map((x) => [F(x.site)]), ', ');", 'file'],
    // 611차: 무늬를 이을 묶음의 이름과 번호들(틀 열쇠), 구멍의 자리를 담지 않은 현장들(파일 글)
    ['if (!view) return this.fail(mix`무늬 ${F(name)}: 묶음이 한 장에', 'dict'],
    // 616차: 모은 채 묶을 수 없는 앞의 현장들과 그 묶음의 번호들(틀 열쇠)
    ['...old.map(({ name, pieces }) => h(', 'dict'],
    ['mix`앞에 모아 여기서 묶을 수 없는 현장입니다.', 'dict'],
    ["return l.length ? [F(l.join(', '))] : null;", 'file'],
    ['mix`철물을 담지 않은 현장입니다.', 'dict'],
    ["return p.title ?? `${uiText('여러 현장')}: ${p.jobs.map(", 'same'],
  ],
  // 611차 나란한 문짝의 무늬 잇기: 못 묶는 까닭에 끼운 번호들, 묶음의 이름에 이은 말, 이음마다의 틈과 어긋남, 나눌 데의 차례들(모두 틀 열쇠)
  'app/matchjob.ts': [
    ['const nosOf = (l: readonly Board[], rows: readonly PlateRow[]): string =>', 'num'],
    ['mix`두께나 재질이 다른 판이라 한 원판에서 자를 수 없습니다: ${', 'dict'],
    ['mix`앞에서 보이는 면의 재질이 다릅니다: ${', 'dict'],
    ['mix`결이 어긋납니다. 결이 위아래인 부품: ${', 'dict'],
    ['mix`「부품마다 90° 돌리기」에서 결을 지키게 한', 'dict'],
  ],
  'app/matchview.ts': [
    // 616차: 모은 현장에서 다른 현장의 부품을 더하려 할 때
    ['mix`${name}: 다른 현장의 부품입니다.', 'dict'],
    ['mix`${name}: 각재라 원판에서', 'dict'],
    ['? mix`${name}: 앞에서 보아 비스듬히', 'dict'],
    ['? mix`${name}: 이미 이 묶음에 있습니다.`', 'dict'],
    ['mix`무늬 ${F(x.name)}: 앞에서 본 모양`', 'dict'],
    ['mix`이미 자르기 시작한 원판에 든 것이 있습니다: ${', 'dict'],
    ['`원판에서 차지하는 자리: ${', 'dict'],
    ['mix`무늬 ${F(x.name)}: 풀었습니다`', 'dict'],
    ['return mix`${F(`${Math.min(a, b) + 1}–${', 'dict'],
    [': `이음 ${fmtCount(l.length)}곳: 어긋남 가장 큰 데 ${', 'dict'],
    ["sort((p, q) => p - q).join(', '));", 'num'],
    ['mix`무늬 ${F(x.name)}: 둘로 나눴습니다`', 'dict'],
    ['`한 장에 들지 않습니다. 묶음의 크기: ${', 'dict'],
    ['mix`무늬 ${F(this.next)}: 묶었습니다.', 'dict'],
    ["const nos = l.map((b) => noTextOf(rows, b.row)).join(', ');", 'num'],
    ['mix`앞에서 본 모양: ${F(nos)}`', 'dict'],
  ],
  // 610차 가진 재료와 발주: 장부에 적는 철물의 이름(이름 · 크기 · 재질 — 언어를 바꿔도 같은 글), 크기의 수들, 재료의 이름들, 사는 곳과 현장마다의 몫, 들고난 줄(재료와 수), 통화
  'app/stockneeds.ts': [
    // 625차: 살 레일의 이름과 길이
    ['export const railNeed = ', 'file'],
    ["kind: 'goods', name: [title, `${size.map(", 'file'],
    ["const names = (l: readonly Pool['jobs'][number][]): Mixed => joinMixed(l.map((x) => [F(x.site)]), ', ');", 'file'],
    // 611차
    ['mix`각재를 담지 않은 현장입니다.', 'dict'],
    ['mix`철물을 담지 않은 현장입니다.', 'dict'],
  ],
  'app/stockview.ts': [
    ["const at = (l: readonly number[]): string => `${l.map((v) => this.len(v)).join(' × ')} ${name}`;", 'num'],
    ["const rest = x.rest.map((v) => `${v.map((y) => this.len(y)).join(' × ')}", 'num'],
    ['mix`토막 더함: ${F(rest)}`', 'dict'],
    ["mixNodes([F(m.day), ' · ', F(this.moved(book, m))])", 'file'],
    ['mix`장부에 같은 재질의 토막이 있습니다: ${', 'dict'],
    ["const from = joinMixed(x.needs.map((y): Mixed => [F(y.name)]), ', ');", 'file'],
    ['mix`현장마다: ${', 'dict'],
    ['mix`모형의 이름: ${from}`', 'dict'],
    ['mix`장부에 크기가 다른 같은 판이 있습니다. 배치의 원판 크기를 바꾸면 쓸 수 있습니다: ${', 'dict'],
    ['mix`${F(mixText(say))}: 산 것으로 적었습니다.', 'dict'],
    ["${n < 0 ? '−' : '+'}${mixText(this.count(x.kind, Math.abs(n)))}`", 'num'],
    ['mix`받는 사람: ${F(shop)}`', 'dict'],
    ["currency ? ` (${currency})` : ''", 'num'],
    ['`길이(${unit}, 결 방향)`', 'dict'],
    ['mix`읽지 못한 줄이 있어 아무것도 바꾸지 않았습니다. 표의 줄 번호: ${', 'dict'],
  ],
  // 593차: 앞에 저장한 파일의 것 가운데 되살리지 않은 것 — 저마다 틀 열쇠에 가구 번호와 크기(수)
  'app/keepview.ts': [
    ['...m.gone.map((x) => joinMixed([[`지금 파일에 없는 가구 ${x.no}`]', 'dict'],
    ['[[`새로 생긴 묶음에 붙인 가구 번호: ${', 'dict'],
    // 594차: 뽑은 부품 번호와 다른 점
    ['[[`달라졌거나 새로 생겨 새 번호를 붙인 부품: ${', 'dict'],
    ['[[`지금 목록에 없는 부품 번호: ${', 'dict'],
    ['[[`개수가 달라진 부품 번호(앞의 개수 → 지금 개수): ${', 'dict'],
    ['[[`모양이나 놓인 방향이 달라져 앞으로 볼 쪽을 되살리지 않은 가구: ${', 'dict'],
  ],
  // 590차: 치수 도면 — 두께마다의 부품 번호(틀 열쇠 둘), 문서 이름과 날짜
  'app/sizeview.ts': [
    ['mix`판 두께: ${F([...thick]', 'dict'],
    // 591차: 적지 못한 안쪽 치수의 자리
    ['? mix`안쪽 높이 ${F(said)}', 'dict'],
    [': mix`안쪽 폭 ${F(said)}', 'dict'],
    ['...mixNodes([F(o.d.name)]), ` · ${date}`', 'same'],
  ],
  // 591차: 작업 묶음 — 크기(수), 재질의 이름(파일 글), 비고(마디마다 사전), 쪽 머리의 문서 이름 · 날짜와 이름
  'app/packview.ts': [
    ['const area = (s: readonly number[]): string =>', 'num'],
    ["clad ? td('is-name', ...mixNodes(joinMixed(r.mats.map(", 'file'],
    ["noted ? td('is-name', notes.join(' · ')) : null", 'dict'],
    ['...mixNodes([F(d.name)]), ` · ${date}`)', 'same'],
  ],
  'app/labelview.ts': [
    ["r.mats.map(plain).join(' / ')", 'file'],
    // 595차: 재질 뒤에 켤 남은 부품의 이름(spares.ts가 옮긴 글)
    ["mats: [same.mats, from(row, k)].filter(Boolean).join(' · ')", 'dict'],
    // 575차: 이름표의 크기와 재단 크기
    ['const area = (mm: readonly number[], digits: number): string =>', 'num'],
  ],
  // 586차: 가공 합계 — 규격의 글(저마다 틀 열쇠), 부품 번호(수)
  'app/worksum.ts': [
    ['mix`지름 ${boreWide(v!,', 'dict'],
    ['mix`입구 지름 ${n(d!)}, 구멍 지름 ${n(own!)}', 'dict'],
    ['mix`길이 ${n(l!)}, 폭 ${full ?', 'dict'],
    ['mix`길이 ${n(l!)}, 폭 ${n(w!)}, 깊이', 'dict'],
    ['mix`폭 ${n(a!)}, 두께 ${n(b!)}, 길이 ${n(c!)}`', 'dict'],
    ['mix`${F(uiText(AROUND[what]))}, 두께 ${num(t!)} ${unit}`', 'dict'],
    [': 안쪽 구멍 둘레`', 'dict'],
  ],
  // 594차: 부품 번호를 모아 적기(「1~4, 7」). worksum.ts에서 옮김
  'app/partno.ts': [
    ['export const runText = (l: readonly (readonly [number, number])[]): string =>', 'num'],
  ],
  // 579차: 각재 자르기 — 묶음의 단면과 재질(파일 글), 원재마다의 각재 이름과 남는 길이(저마다 틀 열쇠)
  'app/barview.ts': [
    ['mix`재질 ${joinMixed(mats.map(', 'file'],
    ['`남는 길이 ${this.len(x.left)} ${plainUnit(this.d.units).name}`])]], ', 'dict'],
    // 598차: CSV의 가구 번호들, 남은 부품의 이름과 쓰는 데(저마다 옮긴 글), 원재마다의 가구(owners.ts가 옮긴 글을 파일 글처럼 끼운다)
    ["who.map(({ u }) => (u?.site ? siteLetter(u.no) : (u?.no ?? '-'))).join(', ')", 'num'],
    ["...(partly(x) ? [uiText(partSaid(x, len, unit))] : [])].join(' · ')", 'dict'],
    ["const whose = (row: number): Mixed => (seats ? [' (', F(unitNos(", 'dict'],
    // 581차: 적은 토막의 갈래 수, 놓은 차례의 두 끝, 인쇄 쪽의 파일 이름과 날짜
    ['head.textContent = n ? `남은 토막부터 쓰기 · ${', 'dict'],
    ['mix`왼쪽 끝: ${put(', 'dict', 2],
    // 622차: 다시 만들 각재의 두 끝을 자른 꼴(틀 열쇠 둘), 그림의 번호와 몇째
    ["const no = [noAt(row), more(c)].filter(Boolean).join(' · ');", 'num'],
    ['mix`오른쪽 끝: ${put(', 'dict', 2],
    ["...mixNodes([F(this.d.name)]), ` · ${new Date().toLocaleDateString(", 'file'],
    // 582차: 원재 길이를 여럿 적는 법과 되묻는 글의 보기, 따로 적은 묶음의 수, 사는 길이마다의 개수
    ['`같은 단면을 여러 길이로 살 수 있으면 세미콜론(;)으로 나눠 모두 적으세요. 예: ${', 'dict'],
    ['길이가 여럿이면 세미콜론(;)으로 나눠 적으세요. 예: ${', 'dict'],
    ['head.textContent = n ? `묶음마다 다른 원재 길이 · ${', 'dict'],
    ["`${long} ${plainUnit(this.d.units).name} × ${fmtCount(n)}`).join(', ')", 'num'],
    // 602차: 굳은 원재의 번호들과, 빈 자리의 길이들(원재마다 옮긴 글을 파일 글처럼 끼운다)
    ['return locks.length ? [`굳은 원재: ${rangeOf(', 'dict'],
    ['mix`굳은 원재에서 부품이 없어진 자리: ${F(', 'dict'],
    ['[`굳은 원재에서 부품이 없어진 자리의 길이(${', 'dict'],
  ],
  // 602차 굳은 원재의 번호들
  'app/laidbars.ts': [["return runs.map(([a, b]) => (a === b ? n(a) : `${n(a)}~${n(b)}`)).join(', ');", 'num']],
  // 565차: 재단 배치 — 이름과 번호 잇기, CSV 칸, DXF 원판 글의 재질(파일 글)
  // 613차 철물 구멍의 틀: 크기와 자리는 틀 열쇠, 어긋난 쪽들과 다른 것들은 옮긴 글끼리 쉼표와 빗금으로 잇는다
  'app/setjob.ts': [
    ['=> put([depth === null ? `지름 ${n(d)} ${unit} 관통 구멍`', 'dict'],
    ['if (face < 2) return `왼쪽 끝에서 ${x}, 아래쪽 끝에서', 'dict'],
    ['if (face < 4) return `아래쪽 끝에서 ${y}, 앞면에서', 'dict'],
    ['return `왼쪽 끝에서 ${x}, 앞면에서', 'dict'],
    ['return put(mix`짝의 자리가 ${n(Math.hypot(a, b, c))}', 'dict'],
    ['...(one ? [mix`짝의 구멍 하나: ${moved(one.by!)}`] : []),', 'dict'],
    ['if (lacks.length) { out.push(mix`${put(tag)}: ${put(joinMixed(', 'same'],
    ['return joinMixed([...by].map(([s, n]): Mixed => [F(s),', 'same'],
  ],
  'app/setsview.ts': [["['', ['짝 없음']], ...(s.mate ? [['had', mix`지금 짝: ${", 'dict']],
  'app/fitstore.ts': [['name = `${x.name.slice(0, NAME - 5)} (${k})`;', 'file']],
  'app/setstore.ts': [['while (names.has(now)) now = `${name.slice(0, NAME - 5)} (${k++})`;', 'file']],
  // 615차 마감 바꿔 보기: 까닭과 견준 줄은 틀 열쇠, 재질과 가구의 이름은 쉼표로 잇는다. 괄호의 차는 앞의 수에 붙는 표기다(다섯 언어에서 같다)
  'app/finishview.ts': [
    ['...missing.map((m): Mixed => mix`세지 않은 것: ${put(m)}`)', 'dict'],
    ['mix`값을 직접 적은 가구라 마감이 달라도 값이 그대로입니다: ${put(joinMixed(', 'dict'],
    ['mix`바꾼 부품의 옆면 재질은 그대로 둡니다: ${put(joinMixed(', 'dict'],
    ['mixNodes(mix`${F(x.name)}: ${put(m)}`)', 'dict'],
    ['mix`${F(x.name)}: 원판과 엣지마다`', 'dict'],
    ["const say = (l: Trial['lines'][number], n: number): Mixed => mix`${put(l.say)}: ${F(", 'dict'],
    ['...mixNodes([...say((b ?? a)!, n), F(` (${this.diff(', 'same'],
  ],
  // 615차 제안서: 고객의 종이. 받는 사람은 견적서와 같은 틀 열쇠, 더한 금액은 괄호로 붙인다
  'app/proposalpaper.ts': [
    ['mix`받는 사람: ${F(x.to)}`', 'dict'],
    ["o.price ? h('p', { class: 'pitch-price' }, h('b', {}, o.price), o.more ? ` (${o.more})`", 'same'],
    ['export const said = (parts: readonly Mixed[]): Mixed => joinMixed(', 'same'],
  ],
  // 616차: 좁아서 그림에 적지 못한 장마다의 폭(이름은 옮겨 끼우고 수는 쉼표로)
  'app/proposalview.ts': [['mix`${F(this.name(k))}: 금액을 적지 않습니다. ${joinMixed(x.whys)}`', 'dict'], ['...rows.map(([say, l]) => mix`${F(uiText(say))}: ${F(', 'dict']],
  // 617차 우리 장으로 벽 채우기: 답과 까닭의 줄은 틀 열쇠(장의 이름은 사람이 붙인 글, 나누는 법과 까닭은 옮겨 끼운다), 크기는 곱셈표로 잇는다
  'app/runview.ts': [
    // 623차 쐐기의 폭(틀 열쇠)
    ['mix`귀가 직각이 아닌데 ㄱ자 장은 직각이라', 'dict'],
    ['return `${[w!, tall!, d!].map(this.n).join(\' × \')}', 'num'],
    ['return joinMixed(own.map((i): Mixed => mix`${F(fmtCount(i + 1))}. ${put(', 'dict'],
    ['bad.push(mix`${F(c.name)}: ${put([a === 1 ?', 'dict'],
    ['await this.stored(was, mix`${F(name)}: 고쳤습니다`);', 'dict'],
    ['mix`${F(added[0]!.name)}: 보관했습니다`', 'dict'],
    ['return mix`${F(name)}: ${F([...new Set(r.stops.map(', 'dict'],
    ['mix`${F(ask.items[item]!.name)}: 늘어난 만큼', 'dict'],
    ['this.input(`form-${a}-${k}`', 'dict'],
    ['mix`지금 크기: ${F(this.sizeText(size))}`', 'dict'],
    ['this.button(`cab-${i}-edit`', 'dict'],
    ['this.button(`cab-${i}-del`', 'dict'],
    ['mix`${F(c.name)}: 보관함에서 뺐습니다`', 'dict'],
    // 618차 옆 벽과 귀의 필러, 좌우 뒤집기
    ["${F(fmtCount(i + 1))}: ${put([label])}`), true));", 'dict'],
    ['mix`${name}: 문이나 서랍이 옆 벽의 장에', 'dict'],
    ["['열 때 걸리는 것이 없음']", 'dict'],
    ['mix`가장 많이 드는 것: ${name}`, ...how]', 'dict'],
    ["const name = [uiText('채운 벽'), this.used.map(", 'num'],
    ["mixText(mix`${F(uiText('옆 벽'))}: ${put([k])}`)", 'dict'],
    ['mix`잰 벽 ${F(wall.name)}: 높이마다의 폭대로', 'dict'],
    ['mix`재지 않아 곧은 것으로 본 것: ${', 'dict'],
    ['mix`${F(c.name)}: 뒤집으면 거울 모양이', 'file'],
    ['mix`${F(ell.name)}: 귀에 맞게 좌우를', 'dict'],
    ['mix`${F(ell!.name)}: 옆에 이어지는 장과', 'dict'],
    ['const said = (i: number, label: string): string => mixText(', 'dict'],
    ['...mixNodes(mix`${F(uiText(WAYS[p.way]))}: ${put(this.planText(', 'dict'],
    ['mix`창을 가립니다: ${', 'dict'],
  ],
  // 617차: 이미 있는 이름에 붙이는 번호(사람이 붙인 이름 그대로)
  'app/cabstore.ts': [['to = `${name} (${k})`', 'file'], ['name = `${x.name.slice(0, NAME - 5)} (${k})`', 'file']],
  // 617차: 필러와 걸레받이가 닿은 장의 이름들(사람이 붙인 이름을 쉼표로)
  'convert/cabs.ts': [['const who = [...new Set(s.units.flatMap(', 'file']],
  // 616차 현장 벽에 맞추기: 까닭과 답의 줄은 틀 열쇠(가구 · 필러 · 판의 이름은 옮겨 끼운다), 가구 번호와 수는 쉼표로 잇는다
  'app/fitview.ts': [
    // 630차: 벽까지 깎지 않은 상판과 그 까닭(가구마다 확인의 덧붙임)
    ["out.push({ unit: unitOf(i), kind: 'wall', n: 1, finds, blinds, notes: ", 'dict'],
    // 629차 함께 맞추는 벽: 벽의 이름과 까닭 · 잰 것(틀 열쇠), 단추의 접근 이름(어느 벽: 무엇을)
    ['...room.lacks.map(({ wall, lack }) => mix`', 'dict'],
    ['...room.clash.map(({ a, b, own }) => mix`', 'dict'],
    ['...room.bare.map((k) => mix`', 'dict'],
    ['return mix`${put(this.wallName(a))} · ${put(this.wallName(b))}`;', 'same'],
    ['mix`나란히 놓은 벽: ${', 'dict'],
    ['...room.meets.map(({ a, b, deg: v, own }) =>', 'num'],
    ['...room.differ.map(({ wall, at, by }) =>', 'dict'],
    ['this.joint ? this.apart() : [mix`', 'dict'],
    ['const btn = (label: string, k: number, run', 'same'],
    ['...this.joints().map(({ name, text: t }) => h(', 'same'],
    // 626차
    ["finds.push(plain(mix`${put(this.stripName(s))}: ${", 'dict'],
    ["plain(mix`${put(this.thing(x.thing))}: ${", 'dict'],
    // 625차: 옆벽까지 뒤에서 앞으로(자리와 거리)
    ["['left', '왼쪽 벽까지 뒤에서 앞으로']", 'num'],
    // 618차 기둥에서 따낼 판
    ['const some = (l: readonly number[]): Mixed => joinMixed(', 'dict'],
    ['mix`${put(this.part(i))}: 왼쪽 끝에서 ${', 'dict'],
    ['mix`따내지 않는 것: ${put(some(hits))}`', 'dict'],
    ["'판이 둘로 갈라지거나 통째로 덮임'", 'dict'],
    // 628차: 맞춘 가구에 하지 못한 것(고친 가구의 머리에 적는다)
    ["mix`${F(uiText('뚫지 못한 구멍'))}: ${", 'dict'],
    ["mix`${F(uiText('기둥만큼 따내지 못한 판'))}: ${", 'dict'],
    ['mix`가구 ${F(nos.join(\', \'))}`', 'dict'],
    // 617차 귀에서 드는 폭
    ['가장 많이 드는 것: ${put(who)}, 서랍을', 'dict'],
    ['return mix`${F(uiText(STRIPS[x.kind]))}(${put(this.units([x.unit]))}): ${', 'dict'],
    ['return mix`${put(this.units(s.units))}: 천장에 ${by} 걸립니다.`', 'dict'],
    ['return mix`${put(this.thing(s.thing!))}: ${put(this.units(s.units))}에', 'dict'],
    ['return mix`폭이 ${by} 모자랍니다. 왼쪽은', 'dict'],
    ['[[`가장 좁은 데 ${this.len(s.low)}: 정한 폭보다', 'dict'],
    ['[[`가장 넓은 데 ${this.len(s.high)}: 정한 폭보다', 'dict'],
    ['cut !== null ? mix`뚫을 판: ${', 'dict'],
    ['[mix`그 자리에 걸리는 것: ${', 'dict'],
    ['this.field(\'기억한 벽 쓰기\', this.select(\'recall\'', 'dict'],
    ['mix`${F(mine.name)}: 지웠습니다`', 'dict'],
    ['const cell = (x: Record<string, N>, i: number', 'dict'],
    ['this.button(`${t}-${i}-del`', 'dict'],
    ['this.long(label, this.input(dash(\'corner\', k, f)', 'dict'],
    ['this.long(label, this.input(dash(\'thing\', i, k)', 'dict'],
    ['this.button(`thing-${i}-del`, \'빼기\'', 'dict'],
    ['rows.map(({ name, text: t }) => mix`${put(name)}: ${put(t)}`)', 'dict'],
    ['...touches.map((t) => h(\'li\', {}, ...mixNodes(mix`', 'dict'],
    ['list(\'fit-stops\', this.stops.map(', 'same'],
    ['...r.astray.map(({ thing, why }): Mixed =>', 'dict'],
    ['const cuts = back.map((b) =>', 'num'],
    ['mix`뒤 변을 ${this.len(most)} 넓게 켠 뒤', 'dict'],
    ['[mix`왼쪽 벽까지 뒤 ${', 'dict'],
    ['mix`${F(mine.name)}: 기억했습니다`', 'dict'],
    ['return [h(\'h1\', next ? { style: \'margin-top:8mm\' } : {}, uiText(title)), p(joinMixed([mix`벽', 'same'],
    ['...this.touches.map((t) => li(mix`', 'dict'],
  ],
  // 614차 크기를 바꾼 가구: 까닭과 살필 것은 틀 열쇠, 부품 이름들은 쉼표로 잇고, 이름과 크기는 파일 글이다
  'app/resizeview.ts': [
    // 631차: 어느 가구: 이 가구의 어느 끝에서 얼마나 겹치거나 벌어졌나
    ['const say = ({ name, axis, side, by }', 'dict'],
    // 619차: 두께를 바꾼 판의 줄과 문이 덮는 폭, 칸의 접근 이름(모두 틀 열쇠, 이름은 파일 글)
    ["...[...by.values()].map(({ x, n }): Mixed => joinMixed([this.part(x.i)", 'dict'],
    ['...[...doors.values()].map(({ i, more }): Mixed =>', 'dict'],
    ['[[`가구의 깊이가 달라집니다: ${', 'dict'],
    ['const input = this.input(`thick-${x.key}`', 'dict'],
    ['const keep = this.select(`keep-${x.key}`', 'dict'],
    ['return `${base} ${([0, 2, 1] as const).flatMap(', 'file'],
    ["return h('li', {}, h('label', { class: 'prow opt' }, x, h('span', { class: 'name', ...SKIP }, ...mixNodes(at === undefined ? mix`${part}: 맞출 수 없음`", 'dict'],
    ['mix`함께: ${put(joinMixed(', 'dict'],
    ['else this.said = [`모음에 더했습니다: ', 'dict'],
  ],
  // 612차: 끝까지 자를 수 없게 서로 물린 부품들(틀 열쇠에 끼운 이름들)
  'app/sawview.ts': [['mix`끝에서 끝까지 잘라 나눌 수 없게 놓여', 'dict']],
  // 621차: 겹쳐 놓인 묶음의 이름들(파일 글)과 그 말(틀 열쇠)
  'app/furnview.ts': [
    ['const two = ([a, b]: Lap): Mixed =>', 'file'],
    ['...one.flatMap((x): Mixed[] => [mix`', 'dict'],
    ['...apart.flatMap((x): Mixed[] => [mix`', 'dict'],
  ],
  // 621차 다시 만들기: 길이 × 폭과 토막들의 크기(수), 제목과 까닭, 뺀 토막의 까닭들(틀 열쇠), 종이의 문서 이름 · 날과 이름표의 가구
  'app/remakepaper.ts': [
    ["unit: [uiText('다시 만든 것'), x.label.unit].filter(Boolean).join(' · ')", 'same'],
    ["h('p', { class: 'draw-doc' }, ...mixNodes([F(x.doc)]), ` · ${x.day}`),", 'same'],
    ['mix`다시 만들기: ${', 'dict'],
  ],
  'app/remakeview.ts': [
    ['return `${l.map((v) => this.len(v, digits)).join(', 'num'],
    ['mix`남는 토막 ${', 'dict'],
    ['mix`다시 만들기: ${', 'dict'],
    ['mix`뺀 토막: ${', 'dict'],
    ['return sheetSvg({ pieces: on,', 'num'],
    ['mix`까닭: ${', 'dict'],
    ['[`결 방향으로 ${', 'dict'],
  ],
  'app/nestview.ts': [
    // 621차: 앞뒤의 재질이 같은지 견주는 글(화면에 적지 않음)
    ["return up.join('\\n') !== rows[row]!.mats.join('\\n');", 'code'],
    // 612차: 이름표의 무늬 묶음과 원판 · 걸음(옮긴 글끼리), 겹쳐 켤 원판의 번호들(틀 열쇠)
    ['at.set(key, [at.get(key), mixText([`원판 ${no} 걸음', 'same'],
    ['번 원판은 부품과 자리가 모두 같아 겹쳐 켭니다.`;', 'dict'],
    ["text(r.names.map(plain).join(' / ')), String(count)", 'dict'],
    // 575차: 배치 CSV의 엣지 칸(마디마다 사전), 배치 DXF에서 셈하지 못한 부품의 이름 뒤 「마감 크기」
    ['const taped = rows.map((r) => (r.rims ? rimTexts(', 'dict'],
    ['const words = { nos: rows.map((_, i) => noTextOf(rows, i)), no: noText, names: rows.map((r, i) => `${mixText(title(r))}', 'dict'],
    // 593차: 부품마다의 가구(owners.ts가 옮긴 글을 파일 글처럼 끼운다)
    ["const whose = (row: number): Mixed => (seats ? [' (', F(unitNos(", 'dict'],
    // 566차: 묶음의 이름(두께·재질), 접는 머리의 고친 수, DXF 원판 글의 크기
    ['return joinMixed([[`두께 ${this.len(g.thick)} ', 'dict'],
    ['head.textContent = n ? `묶음마다 다른 원판 · ${', 'dict'],
    // 568차: 부품마다 90° 돌리기의 고친 수
    ['head.textContent = n ? `부품마다 90° 돌리기 · ${', 'dict'],
    // 569차: 적은 토막의 갈래 수
    ['head.textContent = n ? `남은 토막부터 쓰기 · ${', 'dict'],
    ["...mixNodes(joinMixed(parts, ', '))),", 'file'],
    ["mix`뒤집어 놓은 부품: ${F(over.join(', '))}`", 'num'],
    // 570차: 자르고 남는 토막의 크기들
    ['...mixNodes(mix`자르고 남는 토막: ${joinMixed(', 'dict'],
    ['...g.mats.map(plain), ...(plan.own || plan.scraps ? [`${mm(b.length)}', 'file'],
    // 595차: 남은 부품에서 쓸 수 있는 자리
    ['`쓸 수 있는 자리: 왼쪽 끝에서 ${n(', 'dict'],
    // 602차: 굳은 원판의 번호들과, 빈 자리의 크기들(원판마다 옮긴 글을 파일 글처럼 끼운다)
    ["return l.map((p) => `${this.len(p.dx)} × ${this.len(p.dy)}`).join(', ');", 'num'],
    ['mix`굳은 원판에서 부품이 없어진 자리: ${F(', 'dict'],
    ["`굳은 원판: ${nos.join(', ')}번. ", 'dict'],
    // 611차: 무늬를 이은 자리의 어긋남, 배치도의 묶음과 가구, 묶음마다의 차례와 번호
    ['`무늬를 이은 자리의 가장 큰 어긋남: ${', 'dict'],
    ["return (p) => [matchText(p.match), seats ? unitNo(", 'dict'],
    ['mix`무늬 ${F(name)}: ${F(l.sort(', 'dict'],
    ['`부품이 없어진 자리: ${this.holeSaid(flat)}', 'dict'],
  ],
  // 595차: 더 뚫기만 하면 되는 번호들과 고친 수, 번호와 크기. 남은 부품의 이름과 번호들
  'app/recut.ts': [
    ['`${mine.rows[b!.row]!.no ?? b!.row + 1} ← ', 'num'],
    ["개수): ${add.join(', ')}`", 'dict'],
    ['head.textContent = k ? `이미 자른 개수 고치기 · ${', 'dict'],
    ["`${size.map(n).join(' × ')} ${unit}`", 'num'],
  ],
  'app/spares.ts': [
    ["mix`가구 ${F(nos.join(', '))}`", 'dict'],
    ["[uiText(`번호 없는 것 ${fmtCount(more)}개`)] : [])].join(', ')", 'num'],
  ],
  // 596차 철물 목록: 부품 번호들, 크기, 재질들, 가구마다의 수
  // 598차 재료비 셈: 인쇄 쪽의 파일 이름과 날짜
  // 599차 재단 의뢰표: 표의 칸에 적을 번호들 · 단면 · 가구마다의 수 · 비고의 마디(저마다 옮긴 글)와, 가져오고 지운 서식의 이름(틀 열쇠)
  'app/order.ts': [
    ["map((v) => said(len(v))).join(' × ');", 'num'],
    ["return l.length > 1 ? l.join(', ') : l[0]!; }", 'num'],
    ['return [...[...many].map(([no, n]) => `${no}${times(n)}`)', 'num'],
    ["if (what === 'note') return p.notes.join(' · ');", 'dict'],
  ],
  'app/orderview.ts': [
    ['mix`서식을 가져왔습니다: ${', 'dict'],
    ['mix`서식을 지웠습니다: ${', 'dict'],
    // 600차
    ['mix`견본의 칸으로 서식을 만들었습니다: ${', 'dict'],
  ],
  // 600차 업체 견본: 읽지 못한 까닭(틀 열쇠, 까닭은 따로 옮긴 글)과 머리 줄을 고르는 줄(견본의 글)
  'app/ordersample.ts': [
    ['mix`견본을 읽지 못했습니다: ${', 'dict'],
    ['`${r.at + 1}: ${line(r.cells)}`', 'file'],
  ],
  // 600차 도면 목록의 파일 이름 · 날짜 · 작성자, 종이의 규칙(글 아님)
  'app/sheetlay.ts': [["...mixNodes([F(title.file)]), ` · ${today()}`", 'same']],
  // 601차 작업장 화면: 부품의 크기, 든 가구와 놓인 원판(저마다 옮긴 글을 쉼표로)
  // 620차 공정 시간과 납기: 번호와 몇째들, 표의 칸, 인쇄한 날짜, 몇째 벌, 공정의 이름들과 비율, 공정마다의 시간, 칸의 접근 이름, 날과 답(틀 열쇠)
  'app/leadlist.ts': [
    ['chore.nos = l.map(([row, x]) =>', 'num'],
    ["c.nos.join(', '), c.count, hours(c.secs), remark(c)])", 'num'],
    ["return l.length ? [h('h2', {}, dayName(d.day, x.lang))", 'num'],
    ["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same'],
  ],
  'app/leadneeds.ts': [['const tail = job.sets > 1 ? [` (${c + 1}/${job.sets})`] : [];', 'num']],
  // 622차 칠하기: 표의 머리 글과 단위, 인쇄한 날짜, 붙어서 가려진 넓이(수), 도료의 이름들, 그 밖은 틀 열쇠
  'app/paintpaper.ts': [
    ['const columns = (x: PaintSheet): string[] =>', 'dict'],
    ["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same'],
    ["grid([uiText('번호'), uiText('이름'), uiText('몇째')", 'dict'],
  ],
  // 623차: 문의 경첩과 쇼바 — 인쇄한 날짜, 살필 것의 목록, 줄 번호와 열 머리글(칸의 접근 이름), 자리와 힘(수), 쇼바의 이름과 값, 그 밖은 틀 열쇠
  'app/paintjob.ts': [['mix`도료 ${called(p)}: 횟수와 칠하는 넓이', 'dict']],
  'app/hingepaper.ts': [["r.flags.join(' · ')", 'dict'], ["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same']],
  // 626차: 가구마다 확인 — 무엇: 말(갈래와 답, 부품의 이름과 까닭), 인쇄한 날짜
  'app/surveyjob.ts': [['...(names.length > NAMED ? [[`외 ${', 'dict']],
  'app/surveypaper.ts': [["h('h3', {}, `${x.kinds[k]!}: ${c.state}`)", 'same'], ["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same']],
  'app/surveyview.ts': [['mix`${F(uiText(KINDS[x.kind]))}: ${', 'same'], ['mix`${F(uiText(KINDS[k]))}: ${', 'same']],
  // 625차: 옆벽까지 뒤에서 앞으로 잰 거리, 구멍마다의 틀 열쇠, 서랍의 틀 열쇠와 치수(수), 줄 번호와 열 머리글(칸의 접근 이름), 인쇄한 날짜와 살필 것의 목록, 공구마다의 들어가는 각, 살 레일의 이름
  // 627차: 상판을 나누고 잇기 — 귀와 줄의 이름, 한도와 까닭의 목록, 칸의 이름과 단위, 어느 원판과 이음인지(칸의 접근 이름), 인쇄한 날짜와 이음마다의 말
  'app/topview.ts': [
    ["if ('at' in x) return b.shape!", 'same'],
    ['return many ? mix`', 'same'],
    ['return (plan.sheets ?? []).map(', 'same'],
    ["...(count ?? [least === 'proved'", 'same'],
    ["return [...(l.length ? [mix`${F(uiText('한도를", 'same'],
    ['return blocks.length ? mix`', 'same'],
    ['this.failed = cross ? mix`', 'same'],
    ['else if (got.fitted?.unsplit?.length)', 'same'],
    ["...(kept.length ? [h('p',", 'same'],
    ['this.button(`out-${k}`', 'dict'],
    ['this.button(key(`del-${i}`)', 'dict'],
    ["const list = (name: string, l: readonly [Mixed", 'same'],
    ["const mark = (k: Field): string =>", 'same'],
    ["[uiText('원판'), `${rules.sheets.map(", 'num'],
    ["const plain = Number(this.comma ? own.replace(", 'code'],
    ['this.field(`l-${k}`', 'dict'],
    ['this.field(`w-${k}`', 'dict'],
    ['const seats: [string, Mixed][] =', 'dict'],
    ['? `이음 ${fmtCount(i + 1)}: 안쪽 귀에서`', 'dict'],
    [': `이음 ${fmtCount(i + 1)}: 앞 변의', 'dict'],
  ],
  'app/toppaper.ts': [["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same'], ["l.filter(Boolean).join(' · ')", 'same']],
  'app/holeview.ts': [
    ["text: mix`${put(this.name(i))}: ${put([hole.id ? '적어 둔 판이", 'dict'],
    // 628차: 비스듬하거나 ㄱ자인 판에서 구멍과 같은 줄의 거리
    ['mix`가장 나온 끝이 아니라 구멍과 같은 줄에서 재면: ${', 'dict'],
    ['text: mix`${put(this.name(i))}: ${F(uiText(LACKS', 'dict'],
    ['text: mix`${put(this.name(i))}: ${put(said)}`', 'dict'],
    ['mix`그 자리에 걸리는 것: ${', 'dict'],
    ['mix`뚫지 못함: ${', 'dict'],
    ['떨어짐`))})`;', 'dict'],
    ["this.button(key('del'), '빼기'", 'dict'],
    ["this.button(key('see'), '3D에서 보기'", 'dict'],
  ],
  'app/railpaper.ts': [["r.sag, r.flags.join(' · ')]", 'dict'], ["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same']],
  // 634차 크기를 바꾼 가구와 줄의 폭 나누기가 함께 쓰는 까닭의 글(resizeview.ts에서 옮김)
  'app/sizetext.ts': [
    ['const list = (l: readonly number[]): ReturnType<typeof F> => put(joinMixed(', 'file'],
    ['[mix`긴 쪽이 바뀐 부품: ${list(', 'dict'],
    ['...r.opened.map(({ i, axis, by }): Mixed => mix`${put(part(i))}: 따낸 자리가', 'dict'],
    ['...r.perched.flatMap(({ i, by, at, done }): Mixed[] => (done ? [] : [at === undefined ? mix`${put(part(i))}: 얹은', 'dict'],
    ['...r.parted.map(({ i, n }): Mixed => mix`${put(part(i))}: 한 줄에', 'dict'],
    ['const [n, where] = [fmtCount(l.length), F(', 'file'],
    ["return [why === 'holes' ? mix`구멍이 서로 맞지 않게 된 자리", 'dict'],
  ],
  // 634차 이어진 장의 폭 나누기 — 무엇: 말(장과 부품의 이름은 파일 글), 이름들은 쉼표로 잇고, 구멍의 줄은 옮긴 조각과 수를 잇는다
  'app/rowpaper.ts': [
    ["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same'],
  ],
  // 638차 장 안의 선반 · 서랍 · 칸막이 — 무엇: 말(선반과 칸막이의 이름은 파일 글). 한 칸에 든 크기들은 가운뎃점으로 잇는다
  'app/insideview.ts': [
    ["case 'post': return mix`", 'dict'],
    ["case 'drawer': return mix`", 'dict'],
    ["case 'hinge': return mix`", 'dict'],
    ["case 'iron': return mix`", 'dict'],
    ["case 'tilt': return j ===", 'dict'],
    ["case 'raster': return j ===", 'dict'],
    ["case 'both': return mix`", 'dict'],
    ["case 'out': return mix`", 'dict'],
    ["case 'hit': return mix`", 'dict'],
    ["case 'bite': return mix`", 'dict'],
    ["case 'cover': return mix`", 'dict'],
    ["case 'face': return mix`", 'dict'],
    ["case 'deep': return mix`", 'dict'],
    ["case 'open': return mix`", 'dict'],
    ['default: return mix`', 'dict'],
    ['return s.i === null ? mix`', 'same'],
    ['...plan.slides.map(({ i, by }) => mix`', 'same'],
    ['...plan.lifts.map(({ i, by }) =>', 'same'],
    ['...plan.drops.map((i) => mix`', 'dict'],
    ['...plan.adds.map(({ like, left, right, z }) =>', 'dict'],
    ["h('h4', { class: 'nest-head', ...SKIP }, ...mixNodes(mix`${F(uiText(this.cellName(k)))}", 'same'],
    ["...(options.length > 1 ? [h('div', { class: 'nest-fields' }, this.select(`like-", 'same'],
    ['return mix`${put(this.part(s.i))} (${F(uiText(JOINT', 'same'],
    ['const label = mix`${put(name)}: ', 'same'],
    ['? this.button(`cut-', 'same'],
    [': this.button(`off-', 'same'],
    ["const note: Mixed = s.off ? ['뺀 선반']", 'same'],
    ['if (!left || !right) return', 'same'],
    ['const input = this.number(`post-', 'same'],
    ["return h('div', { class: 'inside-post' }", 'same'],
    ["h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`${F(uiText('처음'))}", 'same'],
    ['...plan.tight.map((k): Mixed => mix`', 'dict'],
    ['...plan.cells.flatMap((c, k) => c.slots.flatMap(', 'same'],
    ['const low = plan.low.map(', 'same'],
    ['return [...by.values()].map(({ m, n }) => (n > 1 ? mix`', 'same'],
    ['...report.drilled.map(({ i, moved, made, shut }): Mixed => mix`', 'dict'],
    ['...report.longer.map(({ i, was, now }): Mixed => mix`', 'same'],
    ['...report.overs.map(({ i, j }): Mixed => mix`', 'dict'],
    // 639차: 쌓인 서랍 — 앞판의 이름은 파일 글, 통의 높이와 남는 높이는 가운뎃점으로 잇는다
    ["case 'tray': return j ===", 'dict'],
    ["case 'grip': return mix`", 'dict'],
    ["case 'over': return mix`", 'dict'],
    ["case 'wall': return mix`", 'dict'],
    ["case 'frame': return mix`", 'dict'],
    ["case 'beam': return mix`", 'dict'],
    ["case 'lid': return mix`", 'dict'],
    ["case 'plain': return mix`", 'dict'],
    ['return joinMixed([...box, ', 'same'],
    ["const head = h('h4', { class: 'nest-head', ...SKIP }, ...mixNodes(mix`${door ?", 'same'],
    ["...(p.stack.mixed ? [h('p', ", 'same'],
    ['return s.n === null ? mix`', 'same'],
    ['const tallName = mix`${put(name)}: ', 'same'],
    ['const said = (word: string)', 'same'],
    ["return h('li', { class: `inside-slot${s.off ? ' is-off' : ''}` }, light, off, h('div'", 'same'],
    ['if (s.off) return [mix`서랍을 뺌: ', 'dict'],
    ['if (s.n === null) return [p.nose ? mix`', 'dict'],
    ['return Math.abs(s.was! - s.tall) > 0.05 && !p.nose ? [mix`', 'same'],
    ['if (!fail) return p.slots.flatMap(', 'same'],
    ["if (fail.why === 'sum') return [", 'dict'],
    ["if (fail.why === 'gap') return [", 'dict'],
    ["if (fail.why === 'none') return [", 'dict'],
    ['return [mix`${name}: 높이를 넣지 않은 앞판에', 'dict'],
    ['...report.slips.map(({ i, by }): Mixed => mix`', 'same'],
    // 640차: 문을 서랍으로 · 통의 높이 · 레일인지 묻기 — 문과 앞판, 판의 이름은 파일 글, 크기와 자리는 가운뎃점과 쉼표로 잇는다
    ["case 'back': return mix`", 'dict'],
    ["case 'web': return mix`", 'dict'],
    ["case 'comb': return mix`", 'dict'],
    ["case 'low': return mix`", 'dict'],
    ["return joinMixed(w.i.map((i) => this.part(i)), ' · ');", 'same'],
    ["...(said.length ? [h('p', { class: 'hint', ...SKIP }", 'same'],
    ["const head = h('h4', { class: 'nest-head', ...SKIP }, ...mixNodes(mix`${put(this.doorName(w))}", 'same'],
    ["const deep = box ? this.number(", 'same'],
    ["for (const [name, v] of Object.entries({ 'aria-label': ", 'same'],
    ['return plans.flatMap((p): Mixed[] => (p.door === null ? [] : [mix`', 'dict'],
    ['}).concat(p.slots.filter((s) => !s.off && s.box?.typed', 'same'],
    ['return mix`${put(this.part(x.i))}: ${F([', 'same'],
    ["h('p', { class: 'hint', ...SKIP }, ...mixNodes(mix`${put(joinMixed(this.counted(own), ', '))}", 'same'],
    ['...report.talls.map(({ i, was, now, near }): Mixed => mix`', 'same'],
    ['...report.proud.map(({ i, by }): Mixed => mix`', 'same'],
    ['...report.bare.map((i): Mixed => mix`', 'dict'],
    ['const torn = piles.flatMap(', 'dict'],
  ],
  // 637차 짠 문의 홈과 장부 — 무엇: 말(문은 번호와 크기로 부른다). 한 칸에 든 크기들은 가운뎃점으로 잇는다
  'app/doorview.ts': [
    ["return mix`${F(fmtCount(k + 1))}. ${F(`${this.n(kind.size[0])}", 'dict'],
    ["case 'bare': return mix`", 'dict'],
    ["case 'buried': return mix`", 'dict'],
    ["case 'apart': return mix`", 'dict'],
    ["case 'fall': return mix`", 'dict'],
    ["case 'slip': return mix`", 'dict'],
    ["case 'short': return mix`", 'dict'],
    ["case 'sunk': return mix`", 'dict'],
    ["case 'tight': return mix`", 'dict'],
    ["case 'swell': return mix`", 'dict'],
    ["case 'glass': return mix`", 'dict'],
    ["case 'through': return mix`", 'dict'],
    ["case 'cup': return mix`", 'dict'],
    ["case 'joint': return mix`", 'dict'],
    ["case 'screw': return mix`", 'dict'],
    ["case 'room': return mix`", 'dict'],
    ["case 'deep': return mix`", 'dict'],
    ["case 'ten': return mix`", 'dict'],
    ["case 'shy': return mix`", 'dict'],
    ["case 'plain': return mix`", 'dict'],
    ["case 'lip': return mix`", 'dict', 2],
    ['default: return mix`${who}: 뒤가 트인', 'dict'],
    ['default: return mix`${who}: 경첩의 컵이 새로', 'dict'],
    ['default: return mix`${who}: 경첩의 컵이나', 'dict'],
    ['[[`왼쪽 ${n(k.posts[0])}`]', 'same'],
    ['[mixText(rail.long - rail.seen', 'same'],
    ["k.deep === null ? uiText('홈을 그리지 않음')", 'same'],
    ["const size = ([x, y, z]: Cut['was']): string =>", 'same'],
    ["return h('div', { class: 'sets-table row-table door-cuts', ...SKIP }, h('table', {}, h('thead', {}, h('tr', {}, ...CUTS", 'same'],
    ["const skipped = plans.flatMap((p, k) => (p.not === 'inner'", 'dict'],
    ["...(lost.length ? [h('h4', { class: 'nest-head' }, '울거미를 가르지 못한 문')", 'dict'],
    ['...plans.flatMap((p, k) => (p.not ? [] : [this.check(`on-', 'dict'],
  ],
  // 636차 앞판의 줄과 틈 맞추기 — 무엇: 말(앞판의 이름은 번호를 붙인 파일 글), 이름들은 쉼표로 잇고, 틈의 크기와 곳 수는 괄호로 적는다
  'app/frontview.ts': [
    ["return put(joinMixed(l.map((f) => this.named(f)), ', '));", 'file'],
    ["case 'frame': { const odd", 'dict'],
    ["case 'cell': return mix`", 'dict'],
    ["case 'slot': return mix`", 'dict'],
    ["case 'nose': return mix`", 'dict'],
    ["case 'tray': return mix`", 'dict'],
    ["case 'thin': return mix`", 'dict'],
    ["case 'gap': return mix`", 'dict'],
    ["case 'lap': return mix`", 'dict'],
    ["case 'cup': return mix`", 'dict'],
    ['default: return swap ? mix`', 'dict'],
    ["case 'out': return mix`", 'dict'],
    ["case 'bite': return mix`", 'dict'],
    ["case 'raster': return mix`", 'dict'],
    ["case 'mixed': return mix`", 'dict'],
    ["case 'left': return mix`", 'dict'],
    ['default: return mix`${who}: 두 앞판이', 'dict'],
    ['const near = besideOf({ near:', 'dict'],
    ['return l.map(({ gap, n }) => `${this.len(gap)} (', 'same'],
    ["return [...(by[2] ? [`${edge}", 'same'],
    ['const line = (keys: readonly string[], text: Mixed, on: boolean): HTMLElement =>', 'same'],
    ["...(steps.length ? [h('h4', { class: 'nest-head' }, '앞면이 나온 깊이가", 'same'],
  ],
  'app/rowview.ts': [
    ["const who = put(joinMixed([...(why === 'clash'", 'file'],
    ["case 'short': return mix`", 'dict'],
    ["case 'long': return mix`", 'dict'],
    ["case 'lo': return mix`", 'dict'],
    ["case 'hi': return mix`", 'dict'],
    ["case 'thin': return mix`", 'dict'],
    ["case 'clash': return mix`", 'dict'],
    ["case 'lap': return mix`", 'dict'],
    ['default: return mix`${who}: 옆 벽까지', 'dict'],
    ["case 'iron': return mix`", 'dict'],
    ["case 'under': return j === undefined", 'dict'],
    ["case 'out': return mix`", 'dict'],
    ["case 'bite': return mix`", 'dict'],
    ['return by > 0 ? mix`${name}: 바꾼 줄과', 'dict'],
    ['const of = (l: readonly string[]): ReturnType<typeof F> =>', 'file'],
    ['return [...(blinds.lo.length ? [mix`', 'dict'],
    ["return `${uiText(x.cut ? '따낸 자리' : '구멍')}", 'same'],
    ['const about = (what: string): string => mixText(mix`', 'same'],
    ['return out.map(({ own, was, now }) =>', 'file'],
    ["const el = this.check(`hole-${side ? 's' : ''}${x.i}-${x.nth}`", 'same'],
    // 636차 벽의 것인지 알 수 없는 귀, 귀에서 만나는 옆 벽의 줄
    ["case 'post': return mix`", 'dict'],
    ["return mix`${put(['옆 벽의 줄'])}: ${put(this.rowName(row))}", 'dict'],
    // 635차 줄째로 높이와 깊이
    ["case 'over': return mix`", 'dict'],
    ["case 'atop': return mix`", 'dict'],
    ["case 'roof': return mix`", 'dict'],
    ['if (axis) return mix`${who}: 줄어든 칸의 판으로', 'dict'],
    ["h('p', { class: 'hint', ...SKIP }, ...mixNodes([`지금 가장 많은 장:", 'dict'],
    ['return [mix`${put([what])}: ${F(far)}`, ...fronts]', 'same'],
  ],
  // 635차 SketchUp으로 되돌리기 — 무엇: 말(가구와 부품의 이름은 파일 글), 저장하는 글의 첫 줄은 이름과 날짜
  'app/backview.ts': [
    ["return `${l.map(this.n).join(' × ')} ${this.per.name}`", 'num'],
    ['else if (file.back.wrong.length) this.failed = mix`', 'dict'],
    ['return mix`${put(whole(all.get(no)))}: ${put(l.length', 'dict'],
    ["if (what === 'new') return mix`더함:", 'dict'],
    ["if (what === 'gone') return mix`없어짐:", 'dict'],
    ["if (what === 'holes') return mix`", 'same'],
    ['return mix`${put(own)}: ${F(`${this.size(was!)}', 'same'],
    ['`${this.host.name} · ${new Date()', 'same'],
    ["`${uiText('한 고침')}: ${this.host.did", 'same'],
    ["h('p', { class: 'hint', ...SKIP }, `${this.saved(r)} · ", 'same'],
  ],
  // 635차 COLLADA의 글(화면에 적지 않는 파일의 꼴)
  'convert/dae.ts': [
    ['const body = pieced.map(([k, l]) => { const pic', 'code'],
    ['${shots.map((id, k) => `<image', 'code'],
    ["${looks.map(effect).join('\\n')}", 'code'],
    ['${looks.map(({ k, name }) => `<material', 'code'],
    ["${geos.join('\\n')}", 'code'],
    ["${defs.join('\\n')}", 'code'],
    ["${tops.map((x) => x.xml).join('\\n')}", 'code'],
  ],
  // 633차 위에서 놓는 인덕션과 개수대 — 무엇: 말(가구와 기구의 이름은 파일이나 사람이 적은 글), 표의 한 칸에 모은 이름과 자리
  'app/droppaper.ts': [
    ["const cells = (x: DropLine): string[] =>", 'same'],
    ["export const dropCsv = (x: DropSheet", 'same'],
    ["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same'],
  ],
  'app/dropview.ts': [
    ["return `${l.map((v) => this.n(v)).join(' × ')} ${this.unit}`", 'num'],
    ["if (b.pull !== undefined) return b.pull < 0.05 ?", 'dict'],
    ["const dig = !c ? [] : c.how === 'cut'", 'dict'],
    ["return joinMixed([mix`${who}: ${zone}. 겹친 만큼은", 'dict'],
    ["return mix`${put(this.part(b.k))}: ${F(uiText(c.how === 'hole'", 'dict'],
    ["const near = (side: Side): Mixed[] =>", 'dict'],
    ["...(x.seam && x.seam.need !== null", 'dict'],
    ["...x.nears.flatMap((q): Mixed[] =>", 'dict'],
    ["if (!m.back) return [say(mix`${what}: 장의 왼쪽", 'dict'],
    ["]))}, 바닥에서 본체의 밑까지 ${low}`)];", 'dict'],
    ["pipes: pipes.join('\\n'), finds:", 'same'],
    ["notes: [...off, ...(x.drawn.length", 'dict'],
    ["const given = RULES.flatMap((k) =>", 'same'],
    ["return { title: this.d.name, notes: [uiText(PROMISE)", 'same'],
    ["out = `${name.slice(0, MOST.name - 5)} (${k})`", 'file'],
    ["this.button(`${id}-del`, '빼기'", 'same'],
    ["this.select(`${key}-to`, ['이미 난 구멍']", 'num'],
    ["this.button(`${key}-pick`, '3D에서 고른 것의 가운데에 맞추기'", 'same'],
    ["this.button(`${key}-del`, '빼기'", 'same'],
    ["this.stops = stuck.map(", 'same'],
  ],
  // 632차 가구 속의 조명 — 무엇: 말(가구와 물건의 이름은 파일이나 사람이 적은 글), 표의 한 칸에 모은 이름과 자리
  'app/lightpaper.ts': [
    ['const bored = holes.map((x) =>', 'num'],
    ["const lines = (t: LightSheet['tables'][number])", 'same'],
    ["h('tr', {}, h('th', { scope: 'row' }, r[0]!,", 'same'],
    ["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same'],
  ],
  'app/lightview.ts': [
    ['cut: () => (c.at === undefined', 'dict'],
    ['thick: () => ((c.by ?? 0) < 0.01', 'dict'],
    ["side: () => (on === 'hole'", 'dict'],
    ['end: () => [`홈의 끝에 남는 살', 'dict'],
    ['iron: () => mix`철물과 부딪힘: ', 'dict'],
    ["twin: () => (on === 'place'", 'dict'],
    ['bump: () => (c.k === undefined', 'dict'],
    ['back: () => mix`맞은 면이나 뒤로 가는 길이 막힘: ', 'dict'],
    ['const who = F(split.groups.map(', 'same'],
    ['return split.sure ? mix`이 안정기 ', 'dict'],
    ['out = `${name.slice(0, MOST.name - 5)} (${k})`', 'file'],
    ["'aria-label': `${mixText(this.itemName(x, none))}: ${uiText('빼기')}`", 'same'],
    ["...(rooms.length > 1 ? [h('div', { class: 'light-rooms'", 'same'],
    ["this.button(`${key}-del`, '빼기', () => void this.editKept(", 'same'],
    ['const del = (key: string, name: Mixed, run: () => void)', 'same'],
    ['const all = (l: Mixed[]): string =>', 'same'],
    ["{ name: uiText(NAMES.places), heads: heads('places'", 'same'],
    ["{ name: uiText(NAMES.wires), heads: heads('wires'", 'num'],
    ['const name = (x: { name: string }, none: string, long?: number)', 'same'],
    ['...profiles.flatMap(({ profile, lot, caps })', 'same'],
    ['const by = (name: Mixed, l: readonly Lack[])', 'same'],
    ['const alone = got.lamps.flatMap((l, i) =>', 'same'],
    ['this.stops = file.fitted.stops.map(', 'same'],
    ["const given = ([['spare', spare, '%']", 'same'],
    ['return { title: this.d.name, notes: [uiText(PROMISE)', 'same'],
  ],
  // 631차 벽에 다는 장의 고정 — 무엇: 말(가구와 고정의 이름은 파일이나 사람이 적은 글), 벽의 글자와 기준
  'app/hangpaper.ts': [
    ['const cells = (r: HangLine): string[] =>', 'same'],
    ['x.lines.flatMap((r) => { const own = cells(r)', 'same'],
    ["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same'],
  ],
  'app/hangview.ts': [
    ['return [alone === ', 'dict'],
    ['...x.shares.map(({ n, pass }, k) => mix`', 'dict'],
    ['...x.joints.map((v, k) => mix`', 'dict'],
    ['thin: () => [`나사가 지나는 판이 얇음: ', 'dict'],
    ['most: () => [`가로로 가장 넓은 간격 안에서', 'dict'],
    ['return plan?.dots.length ? mix`${F(this.share(plan.worst))} · ', 'same'],
    ['out = `${name.slice(0, MOST.name - 5)} (${k})`', 'file'],
    ["at.value = s.at.map(", 'num'],
    ["return h('fieldset', { class: 'nest-lot' }, h('legend', SKIP, ...mixNodes(mix`${put(this.wallName(k))} · ", 'same'],
    ["const on = h('input', { type: 'checkbox', 'data-hang': `unit-${no}-on`", 'same'],
    ["return h('fieldset', { class: 'nest-lot' }, h('legend', {}, h('label', { class: 'prow opt' }, on, h('span', SKIP, `${label}", 'same'],
    ['const l = (all: number[]): string =>', 'num'],
    ['return [`기준에서 오른쪽으로 ${l(', 'dict'],
    ['mix`${put(this.wallName(wall))}${', 'same'],
    ["mix`${put(['고정하는 법'])}: ${", 'same'],
    ['`모든 자세에서 하나가 가장 크게 받는 힘: ', 'dict'],
    ['name: mix`${put(this.wallName(k))} · ', 'same'],
  ],
  // 630차 가전이 들어갈 자리 — 무엇: 말(가구와 부품, 가전의 이름은 파일이나 사람이 적은 글), 크기(폭 × 높이 × 깊이)
  'app/nichepaper.ts': [
    ['const cells = (x: NicheLine): string[] =>', 'same'],
    ['export const nicheCsv = ', 'same'],
    ["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same'],
  ],
  'app/nicheview.ts': [
    ["return `${l.map((v) => this.n(v)).join(' × ')}", 'num'],
    ["one(hi[0] - lo[0], 'left', 'right')", 'num'],
    ['return joinMixed([...new Map(l.map((k) =>', 'same'],
    ['mix`${put(this.unitName(n.unit))}: 그린 가전의 둘레`', 'dict'],
    ['mix`두 가구의 사이: ${', 'dict'],
    ['mix`${put(this.unitName(n.unit))}: ${put([`칸 ${', 'same'],
    ['const lack = (what: string): Mixed =>', 'dict'],
    ["case 'path': return", 'dict'],
    ["case 'shut': return", 'dict'],
    ["case 'swing': return", 'dict'],
    ["case 'beside': {", 'dict'],
    ["case 'sag': return", 'dict'],
    ["case 'lip': return", 'dict'],
    ["return joinMixed(([['left', '왼쪽'], ['right', '오른쪽'], ['top', '위'], ['back', '뒤']]", 'same'],
    ['mix`칸을 막은 것: ${', 'dict'],
    ['mix`남는 틈: ${', 'dict'],
    ['...x.swing.map((s): Mixed =>', 'same'],
    ['out = `${name.slice(0, MOST.name - 5)} (${k})`', 'file'],
    ['this.button(`seat-${i}-del`', 'same'],
  ],
  'app/railview.ts': [
    // 626차
    ['mix`왼쪽 틈 ${', 'dict'],
    ['mix`레일이 들어갈 깊이 ${F(this.long(x.depth!))}, ', 'dict'],
    ['mix`표의 하중 ${F(this.heavy(x.rail!.kg!))}', 'dict'],
    ['mix`실은 물건을 두 화면에 다르게 넣음: ', 'dict'],
    ['mix`들어가는 가장 긴 것 ${', 'dict'],
    ['mix`${F(this.long(x.width))}: 지금과 같음`', 'dict'],
    ['const size = (l: readonly number[]): string', 'num'],
    ['mix`상자의 안 ${', 'dict'],
    ['mix`장의 속 폭 ${', 'dict'],
    ['mix`레일이 들어갈 깊이 ${F(this.long(x.depth))}', 'dict'],
    ['mix`맞는 레일: ${', 'dict'],
    ['mix`표의 하중 ${F(this.heavy(x.rail.kg))}', 'dict'],
    ['mix`레일 하나가 지는 힘: 왼쪽 ${', 'dict'],
    ['다 뺐을 때 더 무거운 쪽 레일의 앞 끝을 누르는 힘 ${', 'dict'],
    ['const own = (k: number, col: number): string =>', 'num'],
    ["this.button(`row-${k}-del`, '빼기'", 'num'],
    ["if (now) now.value = left.join('\\n');", 'code'],
    ["x.box.map((v) => this.n(v)).join(' × ')), td(total", 'num'],
    ['const size = (l: readonly number[] | null): string', 'num'],
  ],
  // 624차: 라우터 프로그램 — 인쇄한 날짜와 파일의 이름들, 「무엇: 까닭 (수)」의 틀, 빈 칸의 이름들, 자리의 폭, 받은 파일들
  'app/routepaper.ts': [["h('p', { class: 'draw-doc' }, `${doc} · ${", 'same'], ["s.files.join(' · ')", 'file']],
  'app/routeview.ts': [
    // 625차: 공구의 번호와 들어가는 각
    ["[[uiText('비스듬히 들어가는 각'), l.map(", 'num'],
    ["F(l.map((m) => mixText(m)).join(' · '));", 'dict'],
    ['mix`${listed(head)}: ${F(uiText(why))}`', 'dict'],
    ['mix`${said} (${F(value)})`', 'dict'],
    ["l.fields.map((f) => uiText(FIELD_NAMES[f])).join(', ')", 'dict'],
    ['return `X ${this.n(x0)} ~ ${', 'num'],
    ["this.say([F(names.join(', '))]);", 'file'],
  ],
  'app/hingestore.ts': [["const plain = comma ? t.replace(", 'code']],
  'app/hingeview.ts': [
    // 626차
    ['mix`이 문의 쇼바를 고르지 않음. 표에서 맞는 것: ${', 'dict'],
    ['mix`더 달 자리: 왼쪽 끝에서 ${', 'dict'],
    ["l.map((s) => this.n(s)).join(', ')} ${this.unit.name}`", 'num'],
    ['mix`무게중심: 왼쪽에서 ${', 'dict'],
    ['mix`아래 끝에서 ${', 'dict'],
    ['mix`왼쪽 끝에서 ${', 'dict'],
    ['mix`문 끝을 드는 힘: ${', 'dict'],
    ['하나의 몫 ${F(this.lf(x.share!))}, 표의 폭은', 'dict'],
    ['mix`더 달 자리: 아래 끝에서 ${', 'dict'],
    ["if (now) now.value = left.join('\\n');", 'code'],
    ["const cell = (k: number, key: 'tall' | 'wide' | 'kg', by: number", 'num'],
    ["this.grid(heads, rules.map((r, k) => [", 'num'],
    ["const cell = (k: number, key: 'lo' | 'hi', col: number)", 'num'],
    ['const name = (k: number): HTMLElement => {', 'num'],
    ["this.grid(heads, stays.map((r, k) => [", 'num'],
    ['mid: x.mid ? say(mix`왼쪽에서 ${', 'dict'],
    ["pull: x.pull === null ? '' : this.force(x.pull), lift:", 'num'],
  ],
  'app/paintview.ts': [
    // 623차: 도료마다의 이름은 calledPaint(셈하는 데로 옮김)
    ["return l.length && this.parts().some((p) => mine.has(p.k)) ? joinMixed(l, ', ') : null;", 'file'],
    ["const field = (k: number, key: 'coats' | 'cover' | 'loss' | 'can', label: string,", 'dict'],
    ["'aria-label': mixText(mix`${calledPaint(p)}: ${F(uiText('빼기'))}`)", 'dict'],
    ['mix`다른 부품에 붙는 데까지 넣었습니다: ${', 'dict'],
    ["p(mix`한 번 칠할 넓이: ${F(this.area(sum))}`, 'lead-day')", 'dict'],
    ['mix`눕혀 늘어놓을 자리: ${', 'dict'],
    ["h('small', {}, ` (${this.n(this.wide(r.hid[k]!), 3)})`)", 'num'],
    ['notes: [mix`한 번 칠할 넓이: ${', 'dict'],
  ],
  'app/leadview.ts': [
    // 623차 칠할 부품을 담지 않은 현장들(틀 열쇠)
    ['mix`칠하는 시간이 들지 않은 현장입니다. ', 'dict'],
    // 622차 끼울 공정과 걸린 시간의 칸 이름(틀 열쇠)
    ['const own = (label: string): string => mixText(mix`${F(r.name)}: ${', 'dict'],
    ['const own = mixText(mix`${F(this.named(s))}: ${', 'dict'],
    ['mix`드는 시간을 넣으면 다 되는 날이 나옵니다. 아직 넣지 않은 공정: ${', 'dict'],
    ['mix`준비가 하루의 일하는 시간보다 깁니다: ${', 'dict'],
    ['mix`실제로 걸린 만큼 늘리거나 줄인 공정: ${', 'dict'],
    ['mix`가구를 나누지 않아 한 가구로 셈한 현장: ${', 'dict'],
    ['mix`다 되는 날: ${', 'dict'],
    ['`${this.step(k)} · ${this.hm(s.secs)}`', 'same'],
    ["mix`부품 ${F(c.nos.join(', '))}`", 'dict'],
    ['const own = (label: string): string => `${name}: ${uiText(label)}`;', 'dict'],
    ['mix`지난 ${fmtCount(l.length)}번: 어림 ${', 'dict'],
    ['this.told = mix`${F(this.step(k))}: 어림 ${', 'dict'],
    ["`${name}: ${uiText('일하는 시간')}`", 'dict'],
  ],
  // 619차 작업장에 남은 것의 표: 몇째들, 머리 글과 단위, 크기, 인쇄한 날짜, 옮긴 머리 글들
  'app/shoplist.ts': [
    ["return out.map(([a, b]) => (a === b ? `${a}` : `${a}~${b}`)).join(', ');", 'num'],
    ['const heads = ({ stages, unit, groups }: ShopList): string[] =>', 'dict'],
    ['const size = (r: ListRow): string =>', 'num'],
    ["h('p', { class: 'draw-doc' }, `${x.title} · ${", 'same'],
    ["['공정', '모두', '완료', '남은 것'].map((v) =>", 'dict'],
    ["x.rows.length ? h('div', { class: 'print-list print-table' }", 'dict'],
  ],
  'app/shopview.ts': [
    // 619차: 더한 단계의 이름(옮긴 글이나 사람이 붙인 이름)을 틀 열쇠에 끼운 것, 이름표에서 찾은 한 장, 합친 결과, 남은 것의 표의 줄
    ['if (stage > 3) return !all ? mix`${put(this.nameOf(stage))}: 할 것 없음`', 'dict'],
    ['mix`모두 표시: ${put(this.nameOf(this.stage))}`', 'dict'],
    ["b.append(h('b', SKIP, ...mixNodes(this.unitName(u))), ...STAGES.map((s) =>", 'dict'],
    ["h('h4', { id: 'shop-one-name', ...SKIP }", 'dict'],
    ["next === null ? h('p', { class: 'shop-note', role: 'status' }", 'dict'],
    ["return l.length ? joinMixed(l.map((s) => this.nameOf(s)), ', ')", 'dict'],
    ['this.note = joinMixed([[`표시 ${fmtCount(got.read)}개를 읽었습니다.`]', 'dict'],
    ['return [{ no: noTextOf(rows, row), name: mixText(this.title(row))', 'file'],
    // 612차: 겹쳐 켤 원판의 번호들(틀 열쇠)
    ["h('h3', SKIP, ...mixNodes(joinMixed([nos.length > 1 ? mix`${", 'dict'],
    ["return [sawn ? `재단 ${", 'num'],
    ["...(x.size.length ? [[`${x.size.map(n).join(' × ')} ${unit}`]] : [])", 'num'],
    ["h('span', SKIP, ...mixNodes(joinMixed(l.map((m) => [F(mixText(m))]), ', ')))", 'same'],
    // 602차: 굳은 장마다의 빈 자리(장의 이름은 옮긴 글)
    ['mix`설계나 재단 크기가 바뀌어 부품이 빠진 자리: ${F(', 'dict'],
    // 606차: 묶음에 든, 아직 자르거나 가공하거나 조립하지 않은 부품의 번호와 개수, 싣지 않은 것
    ["[F([...l].map((x) => timesText(...x)).join(', '))]", 'num'],
    ['mix`자르지 않음: ${nos(l)}`', 'dict'],
    ['mix`싣지 않은 것: ${', 'dict'],
  ],
  // 604차 만들기 전 점검: 구멍의 이름(옮긴 글)을 틀 열쇠에 끼운다. 함께 도는 부품의 번호들, 표와 CSV의 번호, 길이 × 폭, 구멍의 자리
  'app/checkjob.ts': [
    // 618차 처짐과 넘어짐: 받치는 변과 까닭, 넘지 않은 판의 줄, 재질의 이름들, 가구마다의 줄(모두 옮긴 글)
    ['return joinMixed([...by].map(([why, l]): Mixed => mix`${', 'dict'],
    ['say(mix`${F(mixText(partsName(model, list, furn, [x.k])))}: ${', 'dict'],
    ['const blanks = (l: readonly Sagged[]): Mixed => joinMixed(', 'file'],
    ['mix`탄성 계수를 넣지 않아 셈하지 않은 재질: ${', 'dict'],
    ["look('tip', mix`${put(who_)}: ${put(joinMixed([[F(mass(x.kg))]", 'dict'],
    // 619차: 벽에 건 장의 걸이가 지는 힘
    ["look('tip', mix`${put(who_)}: ${put(joinMixed([['벽에 건 장']", 'dict'],
    ['mix`받치는 것을 찾지 못한 판: ${', 'dict'],
    // 616차: 어긋난 선반 구멍 줄의 상대
    ['[mix`견준 줄: ${F(mixText(deep(x.b)))}`]', 'dict'],
    ["if (l.length > 1) return mix`${F(mixText([`${[...new Set(", 'num'],
    ["ids: [rows.map((r) => noOf(list.rows, r)).join(', ')", 'num'],
    ["mix`${put(cut(f.a))}: 바닥이 ${", 'dict'],
    ["mix`${put(cut(f.a))}: 넓은 면까지 ${", 'dict'],
    ["mix`${put(cut(f.a))} ↔ ${put(cut(f.b!))}: 사이가 ${", 'dict'],
    ["mix`${put(cut(f.a))}: 변까지 ${", 'dict'],
    ['[`왼쪽 끝에서 ${n(f.at[0])}, 아래쪽 끝에서 ${', 'dict'],
    ["l.slice(0, 2).map(n).join(' × ')", 'num'],
    // 607차: 문의 이름과 잰 폭들(둘 다 옮긴 글), 짝이 없는 문들의 이름
    ['const text = mixText(mix`${F(mixText(who_))}: ${', 'same'],
    ["look('swing', ...(count.doors ?", 'dict'],
  ],
  // 604차: 소수점(글 아님), 점검의 이름과 본 것(둘 다 옮긴 글), 인쇄한 날짜, 끈 것들
  'app/checkview.ts': [
    // 626차
    ['mix`${F(uiText(CHECKS[find.kind]))}: ${', 'same'],
    ['mix`점검에서 끈 것: ${F(hidden.map(', 'dict'],
    ["const mats = [...new Map((this.list?.rows ?? [])", 'same'],
    ['mix`점검에서 끈 것: ${F(uiText(CHECKS[k]))}`', 'dict'],
    ["const v = Number(s.normalize('NFKC').trim().replace(',', '.'))", 'code'],
    ["return (k === 'fit' || k === 'sag' || k === 'tip' ? l : [joinMixed(l)]).map((m) => mix`${F(uiText(CHECKS[k]))}: ${", 'same'],
    // 618차
    ['mix`가구의 폭 바꿔 보기: ${', 'dict'],
    // 619차
    ['mix`판의 두께 바꿔 보기: ${', 'dict'],
    ["...mixNodes([F(d.name)]), ` · ${date}`", 'same'],
    ["mix`끄고 보지 않은 것: ${", 'dict'],
  ],
  // 603차 조립 설명서: 글감(틀 열쇠)에 옮긴 글을 파일 글처럼 끼운다. 부품의 이름(파일 글), 번호들
  'app/stepview.ts': [
    ["...[...rows].map(([r, n]) => mix`${F(mixText([`${noOf(", 'file'],
    ["const say = (l: readonly number[]): string =>", 'num'],
    ["const text = mixText(mix`${F(this.no(plan, a))} – ${F(this.no(plan, b))}: ${F(joinDetails(", 'same'],
    ["adds: [...this.adds(plan, start, letters)", 'dict'],
    ["mix`닿지만 붙는 꼴을 읽지 못한 부품: ${", 'dict'],
    ["mix`철물: ${", 'dict'],
    ["mix`들어갈 길이 막혀 있습니다. 막는 부품: ${", 'dict'],
    ["mix`모형에서 서로 파고든 부품: ${", 'dict'],
    ["mix`먼저 단 철물에 걸립니다: ${", 'dict'],
    ["const text = said.map(mixText).join(", 'code'],
    ["...mixNodes([F(this.d.name)]), ` · ${date}`", 'same'],
    ["mix`어느 부품에 닿는지 찾지 못해 단계에 적지 않은 철물: ${", 'dict'],
    ["mix`앞으로 옮김: ${", 'dict'],
    ["mix`뒤로 옮김: ${", 'dict'],
    ["mix`앞 단계와 묶음: ${", 'dict'],
    ["mix`단계를 나눔: ${", 'dict'],
    // 633차 조명과 전선
    ["const hang = (i: number, k: number): void =>", 'same'],
    ["if (!when) { put(legs.length - 1, mix`모두 붙인 다음", 'dict'],
    ["put(when.at, when.how === 'before' ?", 'dict'],
    ["...across.map((m): Mixed => mix`옆 장으로", 'dict'],
    ["...lost.map((m): Mixed => mix`어느 단계에서", 'dict'],
  ],
  'app/sheetsview.ts': [["pageRule(' sheet-p', 'p'), SHEET_CSS].join(", 'code']],
  // 600차: 견본 CSV의 나눔표
  'convert/tableread.ts': [["const MARKS = [',', ';',", 'code']],
  // 608차 설치도: 크기의 세 수, 가구와 부품의 번호들(수와 부호), 놓을 것과 살필 것(틀 열쇠), 인쇄한 날짜
  'app/installview.ts': [
    ["return `${l.map((v) => this.n(v)).join(' × ')} ${this.unit}`;", 'num'],
    ["rows.map((r) => noOf(list!.rows, r)))].sort((a, b) => a - b).join(', ')}번`", 'dict'],
    ["return joinMixed([...(nos.length ? [mix`가구 ${F(nos.join(', '))}`]", 'dict'],
    ['mix`${F(mixText(this.who(others)))}: ${F(mixText(this.noteText(x)))}`', 'same'],
    ['mix`먼저 놓을 것: ${', 'dict'],
    ['mix`놓을 길이 막혀 있습니다. 막는 것: ${', 'dict'],
    ['mix`설치한 뒤 설계에서 달라졌거나 없어진 부품: ${', 'dict'],
    ['mix`벽에 등을 대지 않은 것: ${', 'dict'],
    ["h('p', { class: 'draw-doc' }, ...mixNodes([F(this.d.name)]), ` · ${date}`),", 'file'],
  ],
  // 606차 포장과 출고: 크기의 세 수, 부품의 번호와 개수, 묶음의 번호들(수와 부호), 재질의 이름들(파일 글), 싣지 않은 것과 살필 것(틀 열쇠)
  'app/loadview.ts': [
    // 612차: 무게를 넣지 않은 철물의 이름들(틀 열쇠)
    ['mix`무게를 넣지 않아 묶음의 무게에 들지 않은 철물 ${', 'dict'],
    ["return mm ? `${mm.map((v) => fmtNum(", 'num'],
    ["return [...this.tally(parts)].map((x) => timesText(...x)).join(', ');", 'num'],
    // 607차: 옮긴 부품의 번호와 개수, CSV의 든 것과 비고(옮긴 글끼리), 고를 묶음의 번호와 이름
    ['...(x.moved?.length ? [mix`다른 묶음에서 옮긴 부품: ${', 'dict'],
    ['const said = (l: readonly Mixed[]): string => text(l.map((m) => mixText(m)).join(', 'same'],
    ['const named = (x: Load): Mixed => mix`${F(fmtCount(x.no))} · ${', 'same'],
    ['this.moved([mix`${F(fmtCount(at?.no ?? 0))}번 묶음으로 옮김: ${', 'dict'],
    ['mix`부품 ${fmtCount(x.parts.length)}개: ${', 'dict'],
    ['mix`실은 뒤 설계에서 달라졌거나 없어진 부품: ${', 'dict'],
    ["[F(l.map((x) => x.no).join(', '))]", 'num'],
    ['mix`한계를 넘은 묶음: ${', 'dict'],
    ['mix`실은 뒤 설계가 달라진 묶음: ${', 'dict'],
    ['mix`따로 쌀 것으로 골랐지만 지금 목록에 없는 부품: ${', 'dict'],
    ['mix`이름표를 새로 인쇄할 묶음: ${', 'dict'],
    ['mix`밀도를 넣지 않아 무게를 모르는 재질: ${', 'dict'],
    ["mix`쓰지 않은 번호: ${F(gaps.join(', '))}`", 'dict'],
    ['mix`이미 실은 것: ${', 'dict'],
    ['mix`싣지 않은 것: ${', 'dict'],
  ],
  // 606차: 재질의 지문을 짓는 글(화면 글 아님)
  'app/loadworld.ts': [["lotMark(mats.join('\\n'))", 'code']],
  // 605차 견적서: 받는 사람과 합계(틀 열쇠), 더한 줄의 이름과 금액(적은 이름과 옮긴 글)
  'app/quotepaper.ts': [
    ['mix`받는 사람: ${', 'dict'],
    ['mix`합계 ${money(x.sum.total)} (부가세 포함)`', 'dict'],
    ['mix`${F(e.name)}: ${F(asked(', 'same'],
  ],
  // 605차: 부품과 재질의 이름들, 크기의 세 수와 가구 번호들, 앞 견적과 달라진 것과 속셈의 글(틀 열쇠), 가구의 이름과 값이 없는 재료들
  'app/quoteview.ts': [
    ["joinMixed(more.slice(0, 3), ', ')", 'file'],
    ["map(([m]) => [nameText(m)]), ', ')", 'file'],
    ["return s.map(this.len.n).join(' × ');", 'num'],
    ["mix`가구 ${F(x.nos.join(', '))}`", 'num'],
    ['mix`더해진 것: ${', 'dict'],
    ['mix`없어진 것: ${', 'dict'],
    ['mix`크기가 바뀜: ${', 'dict'],
    ['mix`금액이 바뀐 줄: ${', 'dict'],
    ['mix`합계: ${', 'dict'],
    ["size: (s) => s.map((v) => fmtNum(v / per, digits)).join(' × ')", 'num'],
    ['mix`이윤을 달리 넣은 가구: ${', 'dict'],
    ['mix`부가세: ${', 'dict'],
    ['[mix`${F(mixText(this.title(r)))}: ${', 'same'],
    ['들지 않았습니다: ${F(this.money(s.apart))}`', 'dict'],
    ['mix`값을 넣지 않은 재료: ${', 'dict'],
  ],
  'app/costview.ts': [["...mixNodes([F(this.d.name)]), ` · ${new Date().toLocaleDateString(", 'file']],
  'app/goodsview.ts': [
    // 631차: 발주에 넣은 벽 고정: 이름 × 개수 · 632차: 가구 속의 조명에서 넣은 것도 같은 줄로
    ['uiText(title), ', 'same'],
    // 597차: 하나로 묶어 센 것의 이름과 수(틀 열쇠)
    ['`하나로 셈: ${', 'dict'],
    ['noOf(rows, row)).join(', 'num'],
    ["Math.ceil(Math.log10(per)))).join(' × ')} ${name}`;", 'num'],
    // 598차 +1: 재료비 셈에 줄 이름
    ["joinMixed(k.mats.map((x) => [nameText(x)]), ', ')", 'file', 2],
    ["[[F(mixText([`가구 ${u.no}에 ${fmtCount(by.get(u)!)}개`]))]]", 'dict'],
  ],
  'app/printscale.ts': [
    ["Number(x.replace(',', '.'))", 'code'],
    ['` · ${new Date().toLocaleDateString(', 'same'],
  ],
  // 558차: 컴포넌트 목록 CSV의 비고 칸(조각마다 사전)
  'app/partscsv.ts': [[".filter(Boolean).map(uiText).join(' · ')", 'dict']],
  'app/picklist.ts': [["c.textContent ?? '').join(' · ')", 'code']],
  // 308차: 위도·경도 글을 한 조각 함수로(반올림해 0이면 북·동) — 이어 붙이는 「, 」는 그대로
  'app/placetext.ts': [["`${part(lat, 'N', 'S')}, ${part(lon, 'E', 'W')}`", 'num']],
  'app/search.ts': [
    ["names.reverse().join(' › ')", 'file'],
    // 556차: 속성 사전 묶음을 견줄 글 하나로(화면 글이 아님)
    ["attrPairs(x)].flat().join('\\n')", 'code'],
  ],
  'app/snap.ts': [['} · ${', 'same', 8]],
  'app/units.ts': [
    ['`${name} · ${fmt} · 소수', 'dict'],
    ['`${fmt} · 소수 ${precisionOf(d.lengthPrecision, 2)}자리`', 'dict'],
    ['`${fmt} · 1/${2 **', 'same'],
  ],
  'app/vcb.ts': [['this.delBtn.title = `${t} (Delete)`', 'dict']],
  // SKP STL 변환 쪽(src/convert): OBJ 글의 줄 바꿈 잇기(화면 글 아님), 결과 줄 요약(조각 「삼각형 {0}」·「단위 {0}」·「모형 단위 {0}」마다 사전 — 가름 「 · 」 그대로),
  // 쪽 HTML과 어긋난 개발 오류 글(화면 글 아님), 결과 줄 요약·크기 사이 가름(527차: 너무 큰 파일 글은 줄째 뺌)
  'convert/meshfile.ts': [["return `${out.join('\\n')}\\n`;", 'code']],
  'convert/meshjob.ts': [['`STL은 좌표를 32비트 수로 적어', 'dict']],
  // 593차: 배치 DXF의 부품 글 — 이름과 어느 가구의 것인지(앱이 옮겨 넘긴 글)
  'convert/nestdxf.ts': [['const text = [...(owner ? [`${name} · ${owner}`', 'dict'], ['const owner = [words.match?.(piece), words.owner?.(piece)]', 'dict']],
  // 599차: 이름이 겹친 시트의 차례
  'convert/xlsx.ts': [['const tail = ` (${k})`;', 'num']],
  'convert/rules.ts': [
    // 559차: 모서리 선을 넣은 GLB는 삼각형 뒤에 「모서리 n」 조각
    ['`삼각형 ${fmtCount(r.triangles)}${edges} · 단위 ${', 'same'],
  ],
  'convert/tool.ts': [
    ['throw new Error(`${page}: missing ${selector}`)', 'code'],
    ["setText(row.sep, sum ? ' · ' : '')", 'same'],
  ],
  'app/warntext.ts': [
    ["head.endsWith('(') && text.endsWith(')') ? ')' : ''", 'code'],
    ["name.endsWith(')') && head.split('(')", 'code'],
    ["tail = ')'", 'code'],
  ],
  'index.ts': [
    ['`SketchUp 파일을 읽지 못했습니다: ${e instanceof Error', 'dict', 5],
    ['`장면을 만들지 못했습니다: ${e', 'dict'],
    ['`SketchUp 꾸러미(ZIP)가 깨졌습니다: ${found.error}`', 'dict'],
    ['`스타일 파일을 읽지 못했습니다: ${item.name}`', 'dict'],
    ['`재질 파일을 읽지 못했습니다: ${item.name}`', 'dict'],
    // 417차: 그릴 수 없어 버린 카메라 수를 해석기 알림 줄에 더하는 꼬리(model.ts·mfcmodel.ts와 같은 틀 「{0} ({1}개)」)
    ["`${m} (${k.toLocaleString('en-US')}개)`", 'dict'],
  ],
  'mfcmodel.ts': [
    ['파일의 형식(모형 스키마 ${model}, 렌더링 스키마', 'dict'],
    ['`${key} (${index + 1})`', 'file'],
    ["`${m} (${k.toLocaleString('en-US')}개)`", 'dict'],
    ['`형상 앞에서 읽기를 멈췄습니다: ${why(e, at)}`', 'dict'],
    ['`형상을 읽다 멈췄습니다 — 그 앞까지만 그립니다: ${why(e, at)}`', 'dict'],
    ['`형상 뒤의 장면·스타일을 읽지 못했습니다(형상은 다 읽었습니다): ${why(e, at)}`', 'dict'],
  ],
  'model.ts': [["`${m} (${k.toLocaleString('en-US')}개)`", 'dict']],
  'range.ts': [['`ZIP 항목이 잘렸습니다: ${item.name}`', 'dict']],
  'scene-meta.ts': [
    // 531차: 점·벡터 성분은 속성 수 꼴 하나(attrNumberText — 전에는 1e-9 반올림 num)
    ['const triple = (v: readonly number[], text: (n: number) => string): string => `(${text(', 'num'],
    // 512차: 목록 글은 자르지 않아(256개 뒤 「, …」 없음) 줄 끝이 바뀜
    [".join(', ')}]`", 'file'],
    ["`rgba(${v.rgba.join(', ')})`", 'num'],
  ],
  'scene.ts': [
    ['`숨긴 형상 · ${matName} · ${tag}`', 'dict'],
    ['name: `${matName} · ${tag}`', 'file'],
    ['`장면에서 보이는 숨긴 개체 · ${matLabel(bk.mat)} · ${tag}`', 'same'],
    ['`부드러운 모서리 · ${tag}`', 'dict'],
    ['`숨긴 모서리 · ${tag}`', 'dict'],
    ['name: `모서리 · ${tag}`', 'dict'],
    ['`장면에서 보이는 숨긴 개체 모서리 · ${tag}`', 'same'],
    ['${ANNOTATION_LABEL[sk.kind]} · ${sk.tag}`', 'same'],
    ['보조점 · ${sk.tag}`', 'dict'],
  ],
  'worker/notice.ts': [['`아직 읽지 못하는 판입니다: ${releaseName(old)} (${old})`', 'dict']],
  'zip.ts': [
    ['`ZIP 지역 머리가 깨졌습니다: ${item.name}`', 'dict'],
    ['`ZIP 항목이 잘렸습니다: ${item.name}`', 'dict'],
    ['`지원하지 않는 ZIP 압축 방식 ${item.method}: ${item.name}`', 'dict', 2],
  ],
};

const LANGS = ['en', 'ja', 'zh-CN', 'de'] as const;
/** 중국어는 「：」(상태 줄·측정 띠·가상 커서 알림 칸 묶음 다수 — 232차), 일본어(그 묶음 「: 」 — 231차)·영어·독일어는 「: 」 */
const COLON: Record<(typeof LANGS)[number], string> = { en: ': ', ja: ': ', 'zh-CN': '：', de: ': ' };
const tr = (code: string) => (t: string): string => (code === 'ko' ? t : translate(t, code));

describe('240차: 소스에서 화면 글을 이어 붙이는 문장부호(감사 표)', () => {
  it('이어 붙이는 줄은 모두 표에 있고(표 밖 새 줄이면 실패 — 판정을 더한다), 표 줄은 모두 쓰이며, 고친 셋의 옛 꼴은 없다', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    const outside: string[] = [];
    const used = new Map<string, number>();
    for (const file of files)
      codeLines(read(file)).forEach((line, i) => {
        if (!JOIN.test(line)) return;
        const hit = (AUDIT[file] ?? []).filter(([s]) => line.includes(s));
        if (hit.length !== 1) outside.push(`${file}:${i + 1} (표 줄 ${hit.length}) ${line.trim()}`);
        else used.set(`${file}\t${hit[0]![0]}`, (used.get(`${file}\t${hit[0]![0]}`) ?? 0) + 1);
      });
    expect(outside).toEqual([]);
    const counts: Record<Verdict, number> = { dict: 0, same: 0, num: 0, file: 0, code: 0 };
    for (const [file, rows] of Object.entries(AUDIT))
      for (const [s, verdict, n = 1] of rows) {
        expect(used.get(`${file}\t${s}`) ?? 0, `${file}: ${s}`).toBe(n);
        counts[verdict] += n;
      }
    // 셈이 비지 않는 대조(240차 뒤 124줄): 사전 51 · 같음 27 · 수 14 · 파일 글 17 · 화면 글 아님 15 — 417차 사전 +1(index.ts 카메라 알림 수 꼬리)
    // SKP STL 변환 쪽(src/convert): 사전 +1·같음 +2·화면 글 아님 +2. 485차 사전 +1(느린 받기의 받은 바이트 / 전체). 497차 같음 +1(지운 알림 「파일 — 되돌릴 시간」)
    // 499차 같음 −1(지운 알림 시간 글을 빼 파일 글만 — 이음 0). 508차 파일 글 +1(꺼진 태그 이름들). 509차 사전 +1(먼 모형의 STL을 옮긴 거리). 518차 사전 +1(고른 재질의 수 글)
    // 527차 사전 −2(너무 큰 파일 글 — 앱 openFile·변환 쪽 admitFile, 크기로 거절하지 않게 되어 줄째 뺌). 538차 사전 −1(너무 큰 스타일 파일 글 — 크기로 건너뛰지 않게 되어 줄째 뺌). 550차 수 +1(무늬 크기 「가로 × 세로」)
    // 553차 화면 글 아님 +1(치수선 토막의 CSS 변수)
    // 556차 같음 +1(찾은 까닭 줄) · 화면 글 아님 +1(속성 사전을 견줄 글)
    // 558차 파일 글 +1(정의를 골랐을 때 재질 이름들) · 사전 +1(컴포넌트 목록 CSV의 비고 칸)
    // 559차 수 +1(저장한 3D 파일의 요약과 크기)
    // 561차 앞 판과 견주기·축척이 있는 인쇄: 사전 +6 · 같음 +2 · 수 +1 · 화면 글 아님 +1
    // 562차 2D 윤곽의 셈·장면의 태그 이름: 사전 +2 · 같음 +1
    // 563차 판 부품 목록: 사전 +3 · 파일 글 +2 · 수 +1
    // 564차 옆면 구멍의 글·견주기의 단면 이름과 축 원점: 사전 +3 · 파일 글 +1 · 수 +2
    // 565차 재단 배치의 CSV 칸·묶음 이름, 부품과 재질 잇기, 뒤집은 번호: 사전 +2 · 파일 글 +2 · 수 +1
    // 566차 옆면 홈의 글과 CSV 칸, 재단 묶음의 이름과 고친 수: 사전 +5 · 수 +1
    // 567차 끝이 둥근 홈의 글: 사전 +2
    // 568차 부품마다 90° 돌리기의 고친 수: 사전 +1
    // 569차 한쪽 끝만 둥근 홈의 글, 적은 토막의 갈래 수: 사전 +2
    // 570차 바닥이 둥근 홈·둥근 쪽의 글, 자르고 남는 토막의 크기들: 사전 +6
    // 571차 붙는 자리의 구멍 크기와 짝, CSV의 세부 칸, 이름표의 재질: 사전 +4 · 파일 글 +1
    // 572차 두 판의 부품 견주기: 사전 +17 · 수 +3 · 파일 글 +2
    // 573차 뾰족한 끝·접시 자리·V홈 등과 장부의 여유: 사전 +13
    // 574차 옆면 재질의 변과 CSV 칸, 엣지의 도면층: 사전 +4 · 파일 글 +1
    // 575차 마감 크기와 재단 크기, 배치 CSV의 엣지 칸과 배치 DXF의 이름, 붙는 변의 엣지: 사전 +4 · 수 +1 · 파일 글 +1
    // 576차 서로 파여 물린 자리의 폭·깊이·여유: 사전 +7
    // 578차 네모나지 않은 장부의 반지름·좁아진 끝·겹친 모퉁이: 사전 +7
    // 580차 크기가 바뀐 부품의 구멍·홈과 살필 부품의 수: 사전 +11
    // 584차 주먹장 혀의 크기와 여유: 사전 +2
    // 592차 가구를 부르는 글: 사전 +1
    // 591차 작업 묶음과 적지 못한 치수의 자리: 사전 +3 · 같음 +1 · 수 +1 · 파일 글 +1
    // 590차 치수 도면: 사전 +1 · 같음 +1
    // 589차 조립 그림의 인쇄: 사전 +1 · 같음 +1 · 수 +1
    // 588차 부품의 줄의 넓은 면 가공과 가공 도면: 사전 +8 · 같음 +2 · 수 +5 · 파일 글 +2
    // 595차 이미 자른 개수와 남은 부품의 글: 사전 +5 · 수 +3
    // 596차 철물 목록: 사전 +1 · 수 +2 · 파일 글 +1
    // 597차 철물의 조각 빼기: 사전 +2
    // 598차 남은 각재와 재료비: 사전 +2 · 수 +1 · 파일 글 +2
    // 599차 재단 의뢰표와 엑셀 파일: 사전 +3 · 수 +4
    // 600차 업체 견본과 도면 한 벌: 사전 +2 · 같음 +1 · 파일 글 +1 · 글 아님 +2
    // 602차 굳은 원판과 원재: 사전 +7 · 수 +2
    // 603차 조립 설명서: 사전 +11 · 같음 +2 · 수 +1 · 파일 글 +1 · 글 아님 +1
    // 604차 만들기 전 점검: 사전 +6 · 같음 +2 · 수 +3 · 글 아님 +1
    // 605차 견적서: 사전 +11 · 같음 +2 · 수 +3 · 파일 글 +2
    // 606차 포장과 출고: 사전 +12 · 수 +4 · 글 아님 +1
    // 607차 미닫이와 접는 문, 부품 옮기기: 사전 +3 · 같음 +3
    // 608차 설치도: 사전 +6 · 같음 +1 · 수 +1 · 파일 글 +1
    // 609차 여러 현장: 사전 +9 · 같음 +1 · 수 +1 · 파일 글 +3
    // 610차 가진 재료와 발주, 현장마다의 엣지와 철물의 값: 사전 +14 · 같음 +1 · 수 +4 · 파일 글 +5
    // 611차 나란한 문짝의 무늬 잇기, 모은 현장의 각재와 가공 도면: 사전 +23 · 수 +3 · 파일 글 +1
    // 612차 원판을 켜는 차례와 철물의 무게: 사전 +4 · 같음 +1
    // 613차 철물 구멍의 틀: 사전 +7 · 같음 +2 · 파일 글(사람이 붙인 이름) +1
    // 614차 크기를 바꾼 가구: 사전 +7 · 파일 글(부품과 가구의 이름) +3
    // 616차 현장 벽에 맞추기, 모은 현장의 묶음, 선반 구멍 줄, 장마다의 폭: 사전 +26 · 같음 +2 · 수 +1 · 파일 글 +1
    // 617차 귀에서 드는 폭과 우리 장으로 벽 채우기: 사전 +17 · 수 +1 · 파일 글(사람이 붙인 이름) +3
    // 618차 처짐과 넘어짐, 옆 벽과 좌우 뒤집기, 기둥에서 따내기: 사전 +18 · 수 +1 · 파일 글(재질과 철물의 이름) +2
    // 619차 두께 바꾸기, 이름표의 QR과 작업장의 한 장, 더한 단계, 남은 것의 표: 사전 +17 · 같음 +1 · 수 +2 · 파일 글(부품의 이름) +1
    // 620차 공정 시간과 납기, 두 기기의 모음 합치기: 사전 +15 · 같음 +2 · 수 +4 · 파일 글(현장의 이름) +1
    // 621차 다시 만들기와 겹쳐 놓인 묶음: 사전 +8 · 같음 +2 · 수 +2 · 파일 글 +1 · 화면에 적지 않음 +1
    // 622차 칠하기와 사이에 끼울 공정, 각재 다시 만들기: 사전 +12 · 같음 +1 · 수 +2 · 파일 글(도료의 이름) +1
    // 623차 문의 경첩과 쇼바, 쐐기의 폭과 칠할 부품이 없는 현장: 사전 +10 · 같음 +1 · 수 +7 · 화면에 적지 않음 +2
    // 624차 라우터 프로그램: 사전 +4 · 같음 +1 · 수 +1 · 파일 글(받은 파일의 이름) +2
    // 625차 옆벽의 배부름, 콘센트와 전선 구멍, 서랍과 레일: 사전 +17 · 같음 +1 · 수 +7 · 파일 글(레일의 이름) +1 · 화면에 적지 않음 +1
    // 625차 구멍에 걸리는 것이 어느 쪽으로 얼마나 떨어졌는지: 사전 +1
    // 626차 가구마다 확인의 낱낱과 위아래로 여는 문의 자리: 사전 +11 · 같음 +6
    // 628차 함께 고치는 것과, 구멍과 같은 줄의 거리, 맞춘 가구에 하지 못한 것: 사전 +3 · 같음 +2
    // 629차 함께 맞추는 벽: 사전 +6 · 같음 +3 · 수 +1
    // 630차 가전이 들어갈 자리와 묶음에 든 상판: 사전 +12 · 같음 +8 · 수 +2 · 파일 글 +1
    // 631차 벽에 다는 장의 고정과 겹치거나 벌어진 가구, 철물 목록의 벽 고정: 사전 +8 · 같음 +11 · 수 +2 · 파일 글 +1
    // 632차 가구 속의 조명: 사전 +9 · 같음 +17 · 수 +2 · 파일 글 +1
    // 633차 위에서 놓는 인덕션과 개수대, 조립 설명서의 조명과 전선: 사전 +14 · 같음 +11 · 수 +2 · 파일 글 +1
    // 634차 이어진 장의 폭 나누기: 사전 +14 · 같음 +4 · 파일 글 +3(까닭의 글은 resizeview.ts에서 sizetext.ts로 옮겨 그대로)
    // 635차 줄째로 높이와 깊이, SketchUp으로 되돌리기: 사전 +9 · 같음 +6 · 수 +1 · 화면에 적지 않음 +6
    expect(counts).toEqual({ dict: 702, same: 198, num: 110, file: 77, code: 39 });
    // 고친 셋의 옛 꼴: 옮긴 추정 이름 + 반각 쌍점 + 좌표, 「고른 것」·「: 」·설명 세 마디(고르기 후보 글은 코어 기본 틀 — 아래 셋째 it)
    expect(read('app/measure.ts')).not.toContain('`${tr(tip)}: ${at}`');
    expect(read('app/app.ts')).not.toContain("h('span', {}, '고른 것'), ': '");
  });
});

describe('240차: 고친 자리 — 다섯 언어에서 묶음 다수 꼴, 한국어 글은 그대로', () => {
  it('측정 도구 가상 커서 자리 글(keyAtText — keyText·keyPlace가 쓴다): 중국어 「：」, 그 밖 「: 」, 한국어는 바이트까지 옛 글', () => {
    const xyz = ['0 mm', '50 mm', '0 mm'] as const;
    // 한국어: 옛 꼴 `${tip}: X …, Y …, Z …` 그대로
    expect(keyAtText('끝점', xyz, tr('ko'))).toBe('끝점: X 0 mm, Y 50 mm, Z 0 mm');
    expect(keyAtText('끝점 · 100 mm', xyz)).toBe('끝점 · 100 mm: X 0 mm, Y 50 mm, Z 0 mm');
    // 추정이 없으면(빈 곳) 좌표만
    expect(keyAtText('', xyz, tr('zh-CN'))).toBe('X 0 mm, Y 50 mm, Z 0 mm');
    for (const code of LANGS) {
      const t = tr(code);
      expect(keyAtText('끝점', xyz, t), code).toBe(`${t('끝점')}${COLON[code]}X 0 mm, Y 50 mm, Z 0 mm`);
      expect(keyAtText('끝점 · 100 mm', xyz, t), code).toBe(`${t('끝점 · 100 mm')}${COLON[code]}X 0 mm, Y 50 mm, Z 0 mm`);
      // 찍기 알림(keyPlace — 틀 「시작점을 찍었습니다. {0}」에 자리 글)
      expect(t(KEY_MEASURE_TEXT.start).replace('{0}', () => keyAtText('끝점', xyz, t)), code).toContain(`${COLON[code]}X 0 mm`);
    }
    expect(keyAtText('끝점', xyz, tr('zh-CN'))).toBe('端点：X 0 mm, Y 50 mm, Z 0 mm');
    expect(keyAtText('끝점', xyz, tr('ja'))).toBe(`${translate('끝점', 'ja')}: X 0 mm, Y 50 mm, Z 0 mm`);
  });

  it('고르기 도구 가상 커서 후보 글(keyPickMessages의 candidate — 코어 orderedText): 중국어 「：」, 그 밖 「: 」, 한국어는 코어 기본 틀 그대로', () => {
    const num = (v: number): string => `${v} mm`;
    const body = (code: string, name: string): string => {
      const M = keyPickMessageFn(tr(code));
      const label = keySnapText(M, 'pickItem', [name, keySnapText(M, 'pick.mesh')]);
      return orderedText(label, 1, 4, pointText([1, 2, 3], num, M), null, M);
    };
    expect(keyPickMessages(tr('ko')).candidate).toBe(KEY_SNAP_MESSAGES.candidate);
    expect(body('ko', '그룹 Row')).toBe('그룹 Row의 면 2/4: X 1 mm, Y 2 mm, Z 3 mm');
    expect(body('zh-CN', '组 Row')).toBe('组 Row的面 2/4：X 1 mm, Y 2 mm, Z 3 mm');
    expect(body('ja', 'グループ Row')).toBe('グループ Rowの面 2/4: X 1 mm, Y 2 mm, Z 3 mm');
    expect(body('en', 'Group Row')).toBe('Face of Group Row 2/4: X 1 mm, Y 2 mm, Z 3 mm');
    for (const code of LANGS) expect(keyPickMessages(tr(code)).candidate, code).toBe(`{0}${COLON[code]}{1}`);
    // 사전 값이 좌표 꼴로 끝나지 않으면 코어 기본 틀
    expect(keyCandidateText(() => '{0} — {1} {2} {3}')).toBe(KEY_SNAP_MESSAGES.candidate);
    expect(formatKeySnapMessage(keyCandidateText(tr('zh-CN')), ['端点', 'X 1, Y 2, Z 3'])).toBe('端点：X 1, Y 2, Z 3');
  });

  let dispose: (() => void) | undefined;
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
  });

  it('상태 막대 고른 것 칸(frameNodes — 틀 「고른 것: {0}」): 다섯 언어 번역층 아래 틀 머리가 그 언어, 설명 파일 글은 그대로, 앱 원문이 그 칸을 이 함수로 채운다', async () => {
    const picked = mix`그룹 ${fileText('무늬 · 이')} · 면 ${6}`;
    const head: Record<string, string> = { ko: '고른 것: ', en: 'Selected: ', ja: '選んだもの: ', 'zh-CN': '已选：', de: 'Ausgewählt: ' };
    for (const code of ['ko', ...LANGS]) {
      dispose?.();
      document.body.innerHTML = '';
      history.replaceState(null, '', code === 'ko' ? '/opencad-skp/' : `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      // 앱 refreshStatus 꼴: 칸 안 한 마디(data-i18n-skip — 언어를 바꾸면 앱이 다시 그린다)
      const cell = document.createElement('span');
      cell.setAttribute('data-i18n-skip', '');
      cell.append(...frameNodes('고른 것: {0}', picked));
      document.body.append(cell);
      expect(cell.textContent, code).toBe(`${head[code]}${mixText(picked)}`);
      expect(cell.querySelector('[translate="no"]')?.textContent, code).toBe('무늬 · 이');
      // 한국어는 옛 세 마디(「고른 것」·「: 」·설명)를 이은 글 그대로
      if (code === 'ko') expect(cell.textContent).toBe('고른 것: 그룹 무늬 · 이 · 면 6');
    }
    const app = read('app/app.ts');
    // 468차: 같은 글은 같은 마디로(putLive — 카메라 띠·패널 닫힘에서 이 칸이 알림 칸이 됨, selannounce468)
    expect(app).toContain("if (picked.length) putLive(e.stSel, h('span', { 'data-i18n-skip': '' }, ...frameNodes('고른 것: {0}', picked)));");
    // 언어를 바꾸면 다시 그린다(번역층 밖 칸)
    expect(app).toMatch(/addEventListener\('languagechange'[\s\S]*?this\.refreshStatus\(\);/);
  });

  it('새 열쇠 둘(「고른 것: {0}」·KEY_AT_TEXT): 네 사전에 묶음 다수 꼴로 있고, 더해도 화면 번역층이 옮기는 다른 글은 바뀌지 않으며, KEY_AT_TEXT는 좌표 꼴 글만 잡는다', () => {
    const added = ['고른 것: {0}', KEY_AT_TEXT];
    expect(KEY_AT_TEXT).toBe('{0}: X {1}, Y {2}, Z {3}');
    // 218차가 쓰는 곳이 없어 지웠던 열쇠를 그때 값 그대로 되살림(git 9729f90^)
    expect(LANGS.map((c) => catalogs[c]!['고른 것: {0}'])).toEqual(['Selected: {0}', '選んだもの: {0}', '已选：{0}', 'Ausgewählt: {0}']);
    // 좌표 꼴(코어 점 글 'X {0}, Y {1}, Z {2}'과 같은 수 꼴)은 그대로, 이름 뒤 쌍점만 언어마다
    for (const c of LANGS) expect(catalogs[c]![KEY_AT_TEXT], c).toBe(`{0}${COLON[c]}X {1}, Y {2}, Z {3}`);
    expect(KEY_SNAP_MESSAGES.point).toBe('X {0}, Y {1}, Z {2}');
    const samples = ['A', '벽', '그룹 1'];
    const keys = Object.keys(catalogs.en!).filter((k) => !added.includes(k));
    const corpus = new Set<string>(['끝점 · 100 mm', '거리 100 mm (dx 100 mm · dy 0 mm · dz 0 mm)', '면 · 넓이 12.5 m² · 재질 Wood · 태그 Walls', '고른 것', '고른 것만 보기 — 다시 누르면 나머지도 전처럼 보입니다']);
    for (const k of keys) {
      corpus.add(k);
      if (/\{\d+\}/.test(k)) for (const s of samples) corpus.add(k.replace(/\{\d+\}/g, s));
    }
    // 번역층이 그 틀을 맞춰 보는 꼴(사이트 키트 translate — 자리 밖 조각을 그대로, 자리는 아무 글): 좌표 꼴이 아닌 말뭉치 글은 하나도 잡지 않는다
    const frame = new RegExp(`^${KEY_AT_TEXT.split(/\{\d+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*?)')}$`);
    expect([...corpus].filter((t) => frame.test(t))).toEqual([]);
    expect(frame.test('끝점: X 0 mm, Y 0 mm, Z 0 mm')).toBe(true);
    const full = Object.fromEntries(LANGS.map((c) => [c, { ...catalogs[c]! }]));
    const run = (): Map<string, string> => {
      const out = new Map<string, string>();
      for (const c of LANGS) {
        for (const t of corpus) out.set(`${c}\t${t}`, translate(t, c));
        for (const k of keys) out.set(`src\t${c}\t${k}`, sourceMessage(full[c]![k]!));
      }
      return out;
    };
    const after = run();
    try {
      for (const c of LANGS) registerCatalog(c, Object.fromEntries(Object.entries(full[c]!).filter(([k]) => !added.includes(k))));
      const before = run();
      expect(before.size).toBe(after.size);
      expect([...before].filter(([k, v]) => after.get(k) !== v)).toEqual([]);
    } finally {
      for (const c of LANGS) registerCatalog(c, full[c]!);
    }
  });
});
