/**
 * 패널의 처음 탭(태그·재질) 밖 탭 몸통 조각: 정보 탭(52차 — 파일·모형 통계·위치와 그림자·장면·경고·조작 칸)과 구성·선택 탭(226차).
 * 문서를 연 뒤 그 탭을 고를 때만 쓰는 글이라 첫 화면 JS에서 뗐다(47차 속성 사전 칸 attrview.ts처럼 — 52차는 파일 글을 번역층에서 빼느라 늘어난
 * 첫 화면 몫을 이것으로 갚았다). 226차: 구성 탭(나무·한 단계 목록·찾기·정의 표)과 선택 탭(엔티티 정보) 몸통도 panel.ts에서 옮겼다(NC 210차 꼴 —
 * 문서를 열면 처음 보이는 태그·재질 탭과 탭 줄·아래 띠는 패널에 남김). 문서를 보인 패널이 미리 받고, 받은 뒤에는 패널이 곧바로 그린다(panel.ts loadPanelTabs).
 */
import type { SkpAxesMeta } from '../meta';
import { h, icon } from './dom';
import { rove, roveTree, treeKeys } from './kbd';
import { composing } from './keys';
import {
  KIND_LABEL,
  componentImage,
  definitionCounts,
  docLabel,
  folderHidden,
  modelHidden,
  nodeSelection,
  partOfPick,
  releaseName,
  selectedNode,
  selectionDefinition,
  selectionEntity,
  shapeCount,
  unitLabel,
  unitSummary,
  type OutlineRow,
  type Selection,
  type SkpDoc,
} from './doc';
import { entityInfo, type EntityInput, type InfoRow } from './entity';
import { latLonText, northAngleText, shadowLocation, shadowTimeText, sunAzimuthText, tzText } from './placetext';
import { fileText as F, isolateText, mix, nameText } from './filetext';
import { SKP_ACCEPT, fmtCount, fmtNum, fmtPt, formatBytes, formatMs } from './format';
import { mixNodes, mixText, uiName, uiText } from './i18n';
import { moreBtn } from './more';
import { CHILD_LIMIT, LIST_LIMIT, chip, countEl, groupSection, hint, keep, loadFail, row, section, selKey, type TabPanel } from './panel';
import { SEARCH_LIMIT, foundExcerpt, normalizeQuery, parentPath, searchOutline, searchTree, type FoundBy } from './search';
import { partRows, type PartRow } from './parts';
import { shadowOrDefault, sunForShadow } from './sun';
import { NODE_MORE, childrenOf, isSplit, nodeDefinition, nodeName, nodePath, nodeTag, treeDefinitionCounts, type PickMode, type TreeView } from './tree';
import { coordDigits, mmPerSceneUnit, unitsLabel } from './units';
import { coreIssueText, warningParts } from './warntext';

/** 기본 그리기 축(세계 축) — 장면이 기본 축으로 되돌렸을 때 적는다 */
const WORLD_AXES: SkpAxesMeta = { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/** 정보 탭에 처음 그리는 장면 카드·장면 그림·경고 줄 수, 정의 표 줄 수(나머지는 「… n개 더 보기」로 끝까지 — 506차, 전에는 「처음 N개만 보입니다.」 글뿐) */
const SCENE_CARDS = 200;
const SCENE_PICTURES = 100;
const WARN_ROWS = 300;
const DEF_ROWS = 500;
/**
 * 506차: 보이는 수를 두는 열쇠(문서의 childLimit — 나무 노드·모형 바로 아래(-1)·찾은 줄(-2)과 겹치지 않는 음수. 장면 카드와 장면 그림은 함께 나오지 않음).
 * 문서에 두어 장면을 눌러 패널을 다시 그려도 이어 본 만큼 그대로
 */
const ROWS_KEY = -3;
const DEFS_KEY = -4;
const SCENES_KEY = -5;
const WARNS_KEY = -6;
/** 506차: 목록을 first개(이어 보았으면 그만큼)까지 그리고 나머지를 잇는 버튼을 돌려준다(다 그렸으면 null). add(i)는 i번째 칸을 넣고 초점을 받을 칸을 돌려준다 */
function drawList(d: SkpDoc, key: number, first: number, total: number, add: (i: number) => HTMLElement, done?: () => void): HTMLElement | null {
  const draw = (from: number, to: number): HTMLElement => {
    const el = add(from);
    for (let i = from + 1; i < to; i++) add(i);
    return el;
  };
  const shown = Math.min(total, d.childLimit.get(key) ?? first);
  if (shown) draw(0, shown);
  return moreBtn(total, shown, CHILD_LIMIT * 5, (from, to) => {
    d.childLimit.set(key, to);
    const el = draw(from, to);
    done?.();
    return el;
  });
}
/**
 * 352차(WCAG 1.3.1·4.1.2 — NC 338차 꼴): 잘라 그린 목록 줄(나무 줄·찾은 줄·경고 줄)의 전체 수 안 자리. 화면 낭독기는 이것이 없으면 DOM에 있는 줄만 세어
 * 「200개 중 1번째」(자식 1만을 200줄까지 그린 나무)로 읽었다
 */
const inSet = (pos: number, size: number): Record<string, number> => ({ 'aria-posinset': pos, 'aria-setsize': size });

/** 549차: 모형 전체의 면·모서리 수(정보 탭 통계, 선택 탭에서 고른 것이 없을 때)의 뜻 */
const COUNT_NOTE = '면·모서리·인스턴스는 같은 정의를 여러 번 놓아도 한 번만 센 수입니다. 태그·재질·구성 탭의 면 수는 놓인 것마다 셉니다.';

/** 정보 탭 파일 절의 「링크 복사」 단추 */
function linkButton(copyLink: () => void): HTMLElement {
  const b = h('button', { class: 'mini-btn', title: '이 파일을 이 앱으로 여는 링크를 복사합니다' }, '링크 복사');
  b.addEventListener('click', copyLink);
  return b;
}

/** 561차: 견줄 SKP 하나를 고르게 한다(손가락 기기는 거르지 않는다 — app.ts chooseFile). iOS는 문서에 붙지 않은 칸의 결과를 놓칠 수 있어 near 뒤에 붙였다가 뺀다 */
export function pickSkp(near: HTMLElement, run: (file: File) => void, /** 598차: SKP가 아닌 것을 고를 때 */ accept = SKP_ACCEPT): void {
  const input = h('input', { type: 'file', hidden: true, 'aria-hidden': 'true', tabindex: '-1', accept: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? null : accept });
  input.addEventListener('change', () => {
    const f = input.files?.[0];
    input.remove();
    if (f) run(f);
  });
  input.addEventListener('cancel', () => input.remove());
  near.after(input);
  input.click();
}

/**
 * 정보 탭 파일 절의 공유 줄(유입 ④-1·④-2): 주소로 연 파일의 「링크 복사」와 「공유용 HTML로 저장」(받는 사람이 설치 없이 브라우저에서 바로 보는 HTML 한 파일 —
 * 파일이 그대로 들어가 원본도 꺼낼 수 있음과, 547차: 여기서 바꾼 보기는 담기지 않음을 안내 줄로). 둘 다 없으면 null
 */
function shareRow(d: SkpDoc, copyLink?: () => void, shareHtml?: () => void, saveMesh?: () => void, compare?: (file: File) => void, plates?: () => void, sheets?: () => void): HTMLElement | null {
  const link = d.url && copyLink ? linkButton(copyLink) : null;
  let save: HTMLElement | null = null;
  if (shareHtml) {
    save = h('button', { class: 'mini-btn', title: '받는 사람이 설치 없이 브라우저에서 바로 보는 HTML 파일 하나로 저장합니다. 보기 화면은 인터넷에서 OpenCAD 앱을 불러옵니다.' }, '공유용 HTML로 저장');
    save.addEventListener('click', shareHtml);
  }
  let mesh: HTMLElement | null = null;
  if (saveMesh) {
    mesh = h('button', { class: 'mini-btn', title: 'STL·OBJ·GLB 파일이나 2D 윤곽(DXF)으로 저장합니다. 화면에 보이는 것만, 또는 고른 것만 담을 수 있습니다.' }, '3D 파일 저장…');
    mesh.addEventListener('click', saveMesh);
  }
  let cmp: HTMLElement | null = null;
  if (compare && d.source) {
    cmp = h('button', { class: 'mini-btn', title: '다른 SKP 파일 하나를 골라 더해진 것, 빠진 것, 바뀐 것을 3D 보기와 목록에 보입니다' }, '앞 판과 견주기…');
    const box = cmp;
    cmp.addEventListener('click', () => pickSkp(box, compare));
  }
  let panels: HTMLElement | null = null;
  // 그룹이 하나도 없는 모형은 나무가 없어도 찾는다(그룹이 너무 많아 나무를 만들지 못한 것과 다르다)
  if (plates && d.source && (d.tree || !d.outlineSkipped)) {
    panels = h('button', { class: 'mini-btn', title: '가구 판처럼 두께가 고른 부품을 찾아 크기와 개수를 표로 보이고, 부품마다의 윤곽을 한 장의 DXF로 저장합니다' }, '판 부품 목록…');
    panels.addEventListener('click', plates);
  }
  let set: HTMLElement | null = null;
  if (sheets) {
    set = h('button', { class: 'mini-btn', title: '장면들을 표제란과 도면 목록이 있는 도면으로 묶어 인쇄하거나, 실제 크기의 DXF로 저장합니다' }, '도면 한 벌…');
    set.addEventListener('click', sheets);
  }
  if (!link && !save && !mesh && !cmp && !panels && !set) return null;
  return h('div', { class: 'file-share' }, h('div', { class: 'file-acts' }, link, mesh, panels, set, cmp, save), save ? hint('공유용 HTML에는 이 파일이 그대로 들어가 받는 사람이 원본 파일도 꺼낼 수 있습니다.') : null, save ? hint('받는 사람에게는 파일을 처음 연 모습으로 보입니다. 여기서 바꾼 태그·숨김·단면·보기는 담기지 않습니다.') : null);
}

/**
 * 정보 탭의 칸들. applyPage: 장면 카드를 누르면 그 장면으로, copyLink: 주소로 연 파일의 「링크 복사」(유입 ④-1),
 * shareHtml: 연 파일을 품은 「공유용 HTML로 저장」(유입 ④-2), shadowsOn: 지금 그림자를 켰는지(549차 — 없으면 파일·장면의 설정),
 * saveMesh: 「3D 파일 저장」 창(559차), compare: 앞 판과 견주기(561차), plates: 판 부품 목록(563차), sheets: 도면 한 벌(600차)
 */
export function infoSections(d: SkpDoc, applyPage: (index: number) => void, copyLink?: () => void, shareHtml?: () => void, shadowsOn?: boolean, saveMesh?: () => void, compare?: (file: File) => void, plates?: () => void, sheets?: () => void): HTMLElement[] {
  const out: HTMLElement[] = [];
  const s = d.scene;
  const info = d.info;
  const u = unitLabel(s.units);
  const thumb = d.images?.model;
  out.push(
    section(
      '파일',
      thumb ? keep(h('img', { class: 'model-thumb', src: thumb.url, alt: mixText(mix`${F(d.name)} 모형 미리보기(파일 안 그림)`), decoding: 'async' }), 'alt') : null,
      // 이름·값 줄은 절마다 dl 하나로(171차 — panel.ts row)
      h(
        'dl',
        {},
        row('이름', d.name, true),
        row('형식', docLabel(info)),
        row('SketchUp 판', info.version ? `${info.version} (${releaseName(info.version)})` : '모름'),
        d.modelName ? row('모형 이름', d.modelName, true) : null,
        d.modelDescription ? row('설명', d.modelDescription, true) : null,
        d.classifications.length ? row('분류 체계', d.classifications.join(' · '), true) : null,
        row('단위', unitSummary(info, s.units)),
        row('단위 형식', unitsLabel(d.units)),
        row('크기', formatBytes(d.size)),
        row('읽은 시간', formatMs(d.ms)),
      ),
      // 유입 ④-1: 주소로 연 파일은 이 앱으로 그 파일을 여는 링크를 복사한다(포럼·메신저에 붙이는 「이 파일 보기」 — 끌어 놓기·고르기로 연 파일은 주소가 없어 없음).
      // 유입 ④-2: 연 파일은 공유용 HTML로 저장한다(메일·메신저로 보내면 받는 사람이 아무 브라우저에서 바로 본다)
      shareRow(d, copyLink, shareHtml, saveMesh, compare, plates, sheets),
    ),
  );
  const rows: HTMLElement[] = [];
  const add = (k: string, v: number | null): void => {
    if (v !== null) rows.push(row(k, fmtCount(v)));
  };
  add('면', info.faces);
  add('모서리', info.edges);
  add('컴포넌트 정의', info.definitions);
  add('인스턴스', info.instances);
  add('재질', info.materials);
  add('태그', info.tags);
  add('삼각형(펼친 뒤)', info.triangles);
  add('선분(펼친 뒤)', info.segments);
  // 범위 크기·최소·최대(73차에 첫 화면 조각 doc.ts의 boundsSize를 여기로 옮김 — 정보 탭만 쓴다)
  const b = s.bounds;
  if (b) {
    // 267차: 가장 긴 변이 1 단위보다 짧은 모형은 그 변이 두 자리까지 보이게 소수 자리를 늘린다(6자리까지 — 전에는 0.001 mm 모형이 「0 × 0 × 0 mm」)
    const size = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
    const top = Math.max(...size);
    const n = Math.max(coordDigits(s.units), top > 0 && top < 1 ? Math.min(6, 1 + Math.ceil(-Math.log10(top))) : 1);
    rows.push(row('범위 크기', `${fmtNum(size[0], n)} × ${fmtNum(size[1], n)} × ${fmtNum(size[2], n)} ${u}`));
    rows.push(row('최소', fmtPt(b.min, n)), row('최대', fmtPt(b.max, n)));
  }
  // 549차: 묶음이 있는 모형은 세는 뜻을 적는다(면 23인 모형의 태그 탭 면이 모두 59, 정의 표는 셋인데 정의 5처럼 탭끼리 어긋나 보였다)
  const nested = !!info.instances;
  out.push(section('모형 통계', rows.length ? h('dl', {}, ...rows) : null, nested ? hint(COUNT_NOTE) : null, nested ? hint('컴포넌트 정의·재질 수에는 그룹의 정의와 쓰지 않는 것도 들어 있습니다.') : null));
  // 위치(Model Info > 위치)·그림자 설정·옮긴 그리기 축.
  // 549차: 그림자를 기억하는 장면을 고르면 그 장면의 날짜·시각·위치·켜짐(app.ts applyPage와 같은 합치기 — 전에는 3D의 해는 장면 것인데 이 줄들은 파일 것 그대로였다)
  const shPage = d.pages[d.shadowPage ?? -1];
  const own = shPage?.shadow;
  const loc = own ? { georeferenced: false, ...d.location, ...shadowLocation(own) } : d.location;
  const set = own ? { ...d.shadow, ...own } : d.shadow;
  // 날짜·시각이 없는 파일에서 그림자를 켜면 3D는 SketchUp 기본 시각을 쓴다(sun.ts shadowOrDefault) — 그 값과 까닭을 보인다
  const usual = !!shadowsOn && set?.time === undefined;
  const sh = usual ? shadowOrDefault(set) : set;
  const place: HTMLElement[] = [];
  if (loc) {
    const name = [loc.city, loc.country].filter((x) => x && x !== 'N/A').join(', ');
    if (name) place.push(row('장소', name, true));
    if (loc.latitude !== undefined && loc.longitude !== undefined) place.push(row('위도·경도', latLonText(loc.latitude, loc.longitude)));
    place.push(row('지리 참조', loc.georeferenced ? '있음(지도 위치에 맞춤)' : '없음'));
    // 399차: 0°·360° 가까운 각은 자리를 늘리고 0°·360°로 반올림되면 행 없음(전에는 0.001°가 「0°」, 해석이 낸 360이 「360°」)
    const north = loc.northAngle !== undefined ? northAngleText(loc.northAngle) : null;
    if (north) place.push(row('북쪽 각', north));
    if (loc.tz !== undefined) place.push(row('시간대', tzText(loc.tz)));
  }
  if (sh?.time !== undefined) {
    const t = shadowTimeText(sh.time);
    if (t) place.push(row('그림자 날짜·시각', t));
  }
  if (sh && (sh.light !== undefined || sh.dark !== undefined)) place.push(row('밝음·어둠', `${sh.light ?? '?'} · ${sh.dark ?? '?'}`));
  const lit = shadowsOn ?? sh?.display;
  if (usual || sh?.display !== undefined) place.push(row('그림자 보이기', lit ? '켬' : '끔'));
  const sun = sunForShadow(sh);
  // 401차: 방위가 반올림해 360이면 0°(전에는 359.95° 넘는 방위가 「360°」 — 0°와 같은 방향)
  if (sun) place.push(row('해 고도·방위', `${fmtNum(sun.elevation, 1)}° · ${sunAzimuthText(sun.azimuth)}`));
  if (own) place.push(row('그림자를 정한 장면', shPage!.name, !shPage!.unnamed));
  // 지금 그리기 축(73차 — 그리기 축을 기억하는 장면을 고르면 그 장면의 축. 장면이 기본 축으로 되돌렸으면 기본 축도 적는다)
  const axPage = d.axesPage !== null ? d.pages[d.axesPage] : undefined;
  const ax = d.drawAxes ?? (axPage ? WORLD_AXES : null);
  if (ax) {
    place.push(row('그리기 축 원점', `${fmtPt(ax.origin, coordDigits(s.units))}${u ? ` ${u}` : ''}`));
    place.push(row('빨강·초록·파랑 축', [ax.x, ax.y, ax.z].map((a) => fmtPt(a, 3)).join(' · ')));
  }
  // 이름 없는 장면의 "장면 n"은 앱 글(149차 — 번역층이 옮긴다)
  if (axPage) place.push(row('그리기 축을 정한 장면', axPage.name, !axPage.unnamed));
  // 파일과 다른 축을 기억하는 장면이 있거나 장면이 축을 정했으면 장면 규칙을 알린다.
  // 472차(사용자 결정 12-10): 축 칸(원점·빨강·초록·파랑)의 수마다 상대 허용 오차 1e-9로 견준다(1보다 작은 수는 1에 대해 — 단위 벡터 성분·0 가까운
  // 원점). 전에는 JSON 글로 견줘 1e-15 꼴 수 찌꺼기만 다른 장면에도 안내가 떴다. 기본 축(null — 해석기가 칸 합 1e-12 안이면 null)은 WORLD_AXES로 견준다
  const sameAxes = (p: SkpAxesMeta | null | undefined, q: SkpAxesMeta | null | undefined): boolean => {
    const a = p ?? WORLD_AXES;
    const b = q ?? WORLD_AXES;
    return (['origin', 'x', 'y', 'z'] as const).every((k) => a[k].every((v, i) => Math.abs(v - b[k][i]!) <= 1e-9 * Math.max(1, Math.abs(v), Math.abs(b[k][i]!))));
  };
  const sceneAxes = !!axPage || d.pages.some((p) => p.axes !== undefined && !sameAxes(p.axes, d.axes));
  if (place.length || sceneAxes)
    out.push(
      section(
        '위치·그림자',
        place.length ? h('dl', {}, ...place) : null,
        sun ? hint('보기 설정의 "그림자"로 이 날짜·시각·위치의 해 그림자를 켜고 끕니다.') : null,
        usual ? hint('파일에 그림자 날짜·시각이 없어 SketchUp 기본값으로 그립니다. 위치도 없으면 미국 볼더로 봅니다.') : null,
        sun && lit && sun.elevation <= 0 ? hint('이 시각에는 해가 지평선 아래에 있어 그림자를 그리지 않습니다.') : null,
        // 550차: 앱은 면에 드리우는 그림자만 그린다(sun.ts lightingForShadow) — 파일이 그것을 껐으면 켜도 달라지는 것이 없는 까닭
        sun && lit && sun.elevation > 0 && sh?.onFaces === false ? hint('파일에서 면에 드리우는 그림자를 꺼 두어 그림자를 그리지 않습니다. 땅에 드리우는 그림자는 이 앱이 그리지 않습니다.') : null,
        d.drawAxes ? hint('줄자·각도기의 축 고정·기본 평면과 줄자 결과의 dx·dy·dz는 옮긴 그리기 축을 따릅니다.') : null,
        sceneAxes ? hint('그리기 축을 기억하는 장면을 고르면 그 장면의 축으로 바뀌고, 기억하지 않는 장면은 지금 축을 그대로 둡니다(파일을 다시 열면 파일의 축).') : null,
      ),
    );
  const scenes = d.images?.scenes ?? [];
  if (d.pages.length) {
    // 장면(페이지): 누르면 그 장면의 카메라·숨긴 태그·숨긴 개체·단면·스타일을 적용한다
    const thumbs = new Map(scenes.map((sc) => [sc.path, sc.url] as const));
    const grid = h('div', { class: 'scene-grid' });
    const more = drawList(d, SCENES_KEY, SCENE_CARDS, d.pages.length, (i) => {
      const pg = d.pages[i]!;
      const url = (pg.thumbnail && thumbs.get(pg.thumbnail)) || scenes.find((sc) => sc.name === pg.name)?.url || null;
      const on = d.page === i;
      // 도움말은 장면 이름·설명(파일 글). 이름 칸(.scene-cap)은 번역층이 건너뛰므로 앱 글(이름 없는 장면의 "장면 n" — 149차부터 readPage 표시로 가름·활성)은 여기서 옮긴다
      const name = pg.unnamed ? uiText(pg.name) : pg.name;
      const card = h(
        'button',
        { class: `scene-card pick${on ? ' sel' : ''}`, 'aria-pressed': on ? 'true' : 'false', title: [name, pg.description].filter(Boolean).join('\n'), 'data-i18n-keep': 'title' },
        url ? h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async' }) : h('span', { class: 'scene-blank', html: icon('scene', 28) }),
        // 276차: 이름은 제 칸(.scene-name — 말줄임)으로 — 글 마디째면 아주 긴 이름이 뒤 「활성」 칩을 카드 밖으로 밀었다
        // 279차: 이름(파일 글)은 브라우저 쪽 번역도 옮기지 않게 — 「활성」 칩·이름 없는 장면의 「장면 n」은 앱 글이라 둔다
        h('span', { class: 'scene-cap' }, h('span', { class: 'scene-name', translate: pg.unnamed ? null : 'no' }, name), d.activePage === i ? chip(uiText('활성'), uiText('파일을 저장할 때 고른 장면')) : null),
      );
      card.addEventListener('click', () => applyPage(i));
      grid.append(card);
      return card;
    });
    // 320차: 카드 무리는 제목 이름의 묶음(panel.ts groupSection — 장면 그림도)
    out.push(groupSection(`장면 ${fmtCount(d.pages.length)}개`, hint('누르면 그 장면으로 바꿉니다(카메라·숨긴 태그·숨긴 개체·단면·스타일·그림자·그리기 축 중 장면이 기억하는 것). PageUp·PageDown으로도 넘깁니다.'), grid, more));
  } else if (scenes.length) {
    const grid = h('div', { class: 'scene-grid' });
    const more = drawList(d, SCENES_KEY, SCENE_PICTURES, scenes.length, (i) => {
      const sc = scenes[i]!;
      return grid.appendChild(h('figure', { class: 'scene-card', title: sc.name, translate: 'no' }, h('img', { src: sc.url, alt: '', loading: 'lazy', decoding: 'async' }), h('figcaption', {}, sc.name)));
    });
    out.push(groupSection(`장면 그림 ${fmtCount(scenes.length)}개`, hint('파일 안의 장면 미리보기 그림입니다(장면 목록을 읽지 못한 파일).'), grid, more));
  }
  const warns = s.warnings ?? [];
  // 54차: 3D 뷰어 코어가 장면을 받으며 빼거나 고쳐 그린 깨진 입력(코어 0.50.0 sceneIssues)을 해석기 경고 뒤로 잇는다
  const issues = d.coreIssues;
  const count = warns.length + issues.length;
  const warnList = h('ul', { class: 'warns' });
  // 352차: 줄마다 전체 수 안 자리(화면 낭독기가 「경고 N개 중 M번째」 — 보이는 수는 절 제목, NC 338차 꼴). 506차: 300줄 뒤는 「… n개 더 보기」(전에는 볼 길이 없었다)
  // 53차: 경고 끝의 꾸러미 항목 이름(재질·스타일 폴더)은 파일 글로 — 앱 글만 옮겨 넣고 번역층은 건너뛴다(언어를 바꾸면 패널이 다시 그린다)
  const moreWarns = drawList(d, WARNS_KEY, WARN_ROWS, count, (i) =>
    warnList.appendChild(h('li', { 'data-i18n-skip': '', ...inSet(i + 1, count) }, ...mixNodes(i < warns.length ? warningParts(warns[i]!) : [coreIssueText(issues[i - warns.length]!)]))),
  );
  out.push(
    section(
      count ? `경고 ${fmtCount(count)}개` : '경고',
      count ? warnList : hint('해석기가 남긴 경고가 없습니다.'),
      moreWarns,
    ),
    section(
      '조작',
      h(
        'ul',
        { class: 'help' },
        h('li', {}, '왼쪽 끌기: 돌리기 · 오른쪽(가운데) 끌기: 옮기기 · 휠: 확대·축소'),
        h('li', {}, 'F: 전체 보기 · 1~7: 앞·뒤·왼쪽·오른쪽·위·아래·등각 · F7: 격자 · Ctrl/⌘+O: 열기'),
        h('li', {}, '누르기: 고르기(펼친 단계) · Alt+누르기: 가장 안쪽 · 두 번 누르기: 한 단계 들어가기'),
        h('li', {}, 'Esc: 측정 점 지우기 → 한 번 더 누르면 측정 끄기 · 측정 중이 아니면 고른 것 지우기'),
        h('li', {}, '패널 가장자리를 끌면 폭(좁은 화면은 높이)이 바뀝니다. 두 번 누르면 처음 크기로'),
        h('li', {}, '휴대폰: 한 손가락 돌리기 · 두 손가락 옮기기·확대'),
      ),
    ),
  );
  return out;
}

// ───────────────────────── 구성(226차에 panel.ts에서 옮김) ─────────────────────────

/** 나무 전체에서 처음 그리는 줄 수 한도(펼친 노드가 쌓여 다시 그리기가 저절로 무거워지지 않게 — 506차부터 「더 보기」를 누르면 그만큼 늘어난다) */
const TREE_ROW_LIMIT = 4000;

/** 나무 상자(APG Tree View — ↑↓·Home·End·→·←, 줄 하나만 Tab 차례·그 줄의 보이기 체크까지). 줄을 누르거나 초점이 오면 그 줄이 Tab 차례 */
const treeBox = (cls: string, label: string): HTMLElement => {
  const box = h('div', { class: cls, role: 'tree', 'aria-label': label });
  box.addEventListener('keydown', (e) => treeKeys(e, box));
  box.addEventListener('focusin', (e) => {
    const it = (e.target as HTMLElement).closest<HTMLElement>('[role=treeitem]');
    if (it) rove([...box.querySelectorAll<HTMLElement>('[role=treeitem]')], it, true);
  });
  // 줄 안 보이기 체크 둘레의 줄 바탕 누름은 체크로(237차 — 캡처라 줄의 고르기·찾은 줄 조상 펼치기보다 먼저). 초점도 체크로(체크를 바로 누른 꼴 — 같은 줄이라 Tab 차례 그대로)
  box.addEventListener(
    'click',
    (e) => {
      // 352차: 찾은 줄 끝 「… n개 더 보기」는 그 단추가 맡긴 일(새 듣기 없이 이 상자 누름에서 — foundMore)
      const act = moreActs.get(e.target as Element);
      if (act) return act();
      const cb = boxHit(e.target as HTMLElement, e);
      if (!cb) return;
      e.stopPropagation();
      cb.focus({ preventScroll: true });
      cb.click();
    },
    true,
  );
  return box;
};

/**
 * 줄 안 보이기 체크(마우스 화면 15×15)의 누르는 자리 24×24(WCAG 2.5.8, 237차 — 235차 펼치기와 같은 꼴: 보이는 꼴·마디 그대로 두고 줄 안쪽 틈만).
 * 체크는 입력 칸이라 투명 ::after 자리를 붙일 수 없고, 라벨로 감싸면 줄 안 체크 Tab 차례(rove의 `:scope > input`)·손가락 24px 규칙 선택자가 바뀌어 배치 상자로 센다.
 * 자리는 체크를 가운데 둔 24×24 — 앞이 펼치기 단추면 사이 틈의 가운데부터(앞 반은 펼치기의 투명 자리 — 235차) 뒤로 밀고, 뒤 칸(종류 칩)·줄 밖은 넘지 않는다.
 * 누른 곳이 줄 바탕일 때만(체크·펼치기·줄 안 다른 칸을 누른 것은 그대로), 체크가 꺼졌거나 이미 24 이상(손가락 화면 — 43차)이거나 배치가 없으면 null
 */
function boxHit(row: HTMLElement, e: MouseEvent): HTMLInputElement | null {
  if (!row.matches?.('.prow.pick[role=treeitem]')) return null;
  const cb = row.querySelector<HTMLInputElement>(':scope > input[type=checkbox]');
  if (!cb || cb.disabled) return null;
  const r = cb.getBoundingClientRect();
  if (!r.width || !r.height || (r.width >= 24 && r.height >= 24)) return null;
  const R = row.getBoundingClientRect();
  const prev = cb.previousElementSibling;
  const lo = prev?.localName === 'button' ? (prev.getBoundingClientRect().right + r.left) / 2 : R.left;
  const hi = cb.nextElementSibling?.getBoundingClientRect().left ?? R.right;
  const x0 = Math.max(lo, r.left - Math.max(0, 24 - r.width) / 2);
  const y0 = Math.max(R.top, r.top - Math.max(0, 24 - r.height) / 2);
  const x1 = Math.min(hi, x0 + Math.max(24, r.width));
  const y1 = Math.min(R.bottom, y0 + Math.max(24, r.height));
  return e.clientX >= x0 && e.clientX < x1 && e.clientY >= y0 && e.clientY < y1 ? cb : null;
}

/** 찾은 수 글 */
function foundText(total: number, shown: number): string {
  if (!total) return '찾은 항목이 없습니다.';
  return total > shown ? `찾은 항목 ${fmtCount(total)}개 중 처음 ${fmtCount(shown)}개` : `찾은 항목 ${fmtCount(total)}개`;
}

/** 352차: 찾은 줄 「더 보기」 단추 → 누르면 할 일(나무 상자 누름이 부른다 — 새 듣기 0) */
const moreActs = new WeakMap<Element, () => void>();
/** 352차: 찾은 줄을 보이는 수의 열쇠(문서의 childLimit — 나무 「더 보기」와 같은 곳, 노드 차례·모형 바로 아래(-1)와 겹치지 않는 -2) */
const FOUND_KEY = -2;

/**
 * 352차(2026-11-02 사용자 「처리는 로컬이니 파일 크기로 거절하거나 자르지 말 것」 — NC 338차 코드 찾기 한도 거둠 꼴): 찾은 결과는 모두 쥐고(전에는 SEARCH_LIMIT 500개만
 * 받아 501째부터는 볼 길이 없었다 — 찾은 수 글만 「N개 중 처음 500개」) 보이는 줄만 SEARCH_LIMIT부터 나눠 그린다(나무 「더 보기」 꼴 — 한 번에 그리는 마디 수는 그대로).
 * 보이는 수는 문서에 두어 다시 그려도(고르기·보이기·장면) 그대로, 글자를 새로 치면 처음부터. 돌려주는 값은 이번에 그릴 찾은 줄 수
 */
function foundShown(d: SkpDoc, total: number, typed: boolean): number {
  if (typed) d.childLimit.delete(FOUND_KEY);
  return Math.min(total, d.childLimit.get(FOUND_KEY) ?? SEARCH_LIMIT);
}

/** 352차: 찾은 줄 끝 「… n개 더 보기」(나무 「더 보기」와 같은 꼴·같은 글 — 나무 줄, 자리는 다음 찾은 줄의 자리). 키보드로 누르면 새로 보인 첫 줄로(193차 꼴) */
function foundMore(list: HTMLElement, d: SkpDoc, shown: number, total: number, refill: () => void): void {
  if (shown >= total) return;
  const b = h('button', { class: 'mini-btn more-btn', role: 'treeitem', 'aria-level': '1', ...inSet(shown + 1, total) }, `… ${fmtCount(total - shown)}개 더 보기`);
  moreActs.set(b, () => {
    const had = document.activeElement === b;
    d.childLimit.set(FOUND_KEY, shown + SEARCH_LIMIT * 2);
    refill();
    if (had) list.querySelectorAll<HTMLElement>('[role=treeitem]')[shown]?.focus({ preventScroll: true });
  });
  list.append(b);
}

/** 구성 탭 몸통(나무가 있으면 나무, 없으면 모형 바로 아래 한 단계 목록)과 컴포넌트 정의별 개수 표 */
export function renderOutline(p: TabPanel, d: SkpDoc): void {
  if (d.tree) {
    renderTree(p, d, d.tree);
    return;
  }
  if (d.outlineSkipped) {
    p.body.append(
      section(
        '그룹·컴포넌트',
        hint(`모형 바로 아래 그룹·컴포넌트가 ${fmtCount(d.outlineSkipped)}개로 많아, 화면이 느려지지 않게 하나씩 고르기를 껐습니다. 태그와 재질로 나눠 보세요.`),
      ),
    );
    return;
  }
  // 나무가 없는 파일도 한 단계 나무로(줄 안 보이기 체크가 단추 안에 들지 않게 — 44차)
  const list = treeBox('plist', '그룹·컴포넌트');
  const found = h('p', { class: 'hint search-note', hidden: true, 'aria-live': 'polite' });
  const cut = h('p', { class: 'hint', hidden: true }, `처음 ${fmtCount(LIST_LIMIT)}개만 보입니다.`);
  const fill = (typed = false): void => {
    list.innerHTML = '';
    const q = normalizeQuery(d.outlineQuery);
    // 352차: 찾은 줄은 모두 쥐고 보이는 줄만 나눠 그린다(foundShown·foundMore), 줄마다 전체 수 안 자리(inSet)
    const res = q ? searchOutline(d.outline, d.outlineQuery, Infinity, d) : null;
    const total = res ? res.total : d.outline.length;
    const shown = res ? foundShown(d, total, typed) : Math.min(total, LIST_LIMIT);
    (res ? res.rows : d.outline).slice(0, shown).forEach((r, i) => list.append(outlineRow(p, d, r, i + 1, total, res?.why(r))));
    if (res) foundMore(list, d, shown, total, fill);
    putFound(found, res ? foundText(total, shown) : null, typed);
    cut.hidden = !!res || d.outline.length <= LIST_LIMIT;
    p.refreshSelection();
    p.refreshVisibility();
    roveTree(list);
  };
  fill();
  const groups = d.outline.filter((r) => r.kind === 'group').length;
  const comps = d.outline.filter((r) => r.kind === 'component').length;
  p.body.append(
    section(
      `모형 바로 아래 ${fmtCount(d.outline.length)}개`,
      pickBar(p, d),
      searchBox(d, fill),
      hint(`그룹 ${fmtCount(groups)} · 컴포넌트 ${fmtCount(comps)}. 누르면 강조하고, 두 번 누르면 그쪽으로 확대합니다.`),
      found,
      list,
      cut,
    ),
  );
  renderDefinitions(p, d, definitionCounts(d.outline).filter((x) => x.kind === 'component'), '컴포넌트 정의별 개수');
}

/** 찾은 줄의 까닭 글: 이름·정의·태그가 아니라 재질·설명·속성으로 맞았을 때(556차, 557차부터 바로 놓인 형상 줄도) */
const whyEl = (d: SkpDoc, why: FoundBy | null | undefined): HTMLElement | null =>
  why ? h('small', { class: 'path why' }, [uiText(why.by), ...[why.key, foundExcerpt(why.text, d.outlineQuery)].filter(Boolean).map((x) => isolateText(x!))].join(' · ')) : null;

/** 윗단계 목록 한 줄(나무가 없을 때, 나무에서는 바로 놓인 형상 줄). pos·size: 그 목록 전체 수 안 자리(352차 — inSet). why: 찾은 까닭(whyEl) */
function outlineRow(p: TabPanel, d: SkpDoc, r: OutlineRow, pos: number, size: number, why?: FoundBy | null): HTMLElement {
  const sel: Selection = { kind: 'outline', index: r.index };
  const cb = keep(h('input', { type: 'checkbox', 'data-outline': String(r.index), 'aria-label': mixText(mix`${nameText(r.name)} 보이기`) }), 'aria-label');
  cb.checked = !d.hiddenOutline.has(r.index);
  cb.addEventListener('change', () => p.host.setOutlineVisible(r.index, cb.checked));
  cb.addEventListener('click', (e) => e.stopPropagation());
  // 342차: 덧글(정의 · 태그 — 파일 글 둘)은 이름마다 가둔다(앞 이름의 U+202E가 「 · 」와 뒤 이름을 뒤집지 않게 — filetext.ts isolateText)
  const sub = [r.definition && r.definition !== r.name ? r.definition : null, r.kind !== 'loose' ? r.tag : null].filter(Boolean).map((x) => isolateText(x!)).join(' · ');
  const item = h(
    'div',
    { class: `prow pick${why ? ' search-row' : ''}`, role: 'treeitem', 'aria-level': '1', ...inSet(pos, size), tabindex: '0', 'data-sel': selKey(sel), title: `${uiName(r.name)}${sub ? ` (${sub})` : ''} — ${uiText('누르면 강조, 두 번 누르면 확대')}`, 'data-i18n-keep': 'title' },
    // 557차: 찾은 줄은 펼침 자리가 없는 다른 찾은 줄과 첫머리를 맞춘다
    d.tree && !normalizeQuery(d.outlineQuery) ? h('span', { class: 'twisty-space' }) : null,
    cb,
    h('span', { class: `kind k-${r.kind}` }, KIND_LABEL[r.kind]),
    h('span', { class: 'name', translate: 'no' }, uiName(r.name), sub ? h('small', {}, ` ${sub}`) : null, whyEl(d, why)),
    countEl(shapeCount(r.faces, r.edges)),
  );
  bindPick(p, item, d, sel);
  return item;
}

/**
 * 546차: 구성 탭 줄이 꺼진 태그 때문에 3D에 없는지(노드 → 참) — 그 그룹이나 감싼 그룹의 태그(또는 그 태그가 든 폴더)가 꺼짐. 전에는 태그를 꺼 3D에서 사라진
 * 그룹이 나무에서는 체크된 보통 줄이라, 눌러도 아무것도 강조되지 않는 까닭을 알 수 없었다. SketchUp은 2020부터 꺼진 태그의 것을 아웃라이너에 흐리게 남긴다.
 * 안쪽의 기본 태그는 바깥 태그를 따르므로 보지 않는다(tagnodes.ts topOff와 같은 규칙)
 */
export function rowTagOff(d: SkpDoc): (n: number) => boolean {
  const t = d.tree;
  const off = new Set(d.tags.filter((x) => d.hiddenTags.has(x.name) || folderHidden(d, x.folder)).map((x) => x.name));
  const base = d.tags.find((x) => x.default)?.name;
  return (n) => !!t && off.size > 0 && nodePath(t, n).some((k) => off.has(nodeTag(t, k)) && (nodeTag(t, k) !== base || t.parent[k]! < 0));
}

/** 누르기(강조)·두 번 누르기(확대)·Enter */
function bindPick(p: TabPanel, item: HTMLElement, d: SkpDoc, sel: Selection, extraKeys?: (e: KeyboardEvent) => boolean): void {
  const choose = (): void => p.host.select(selKey(d.selection) === selKey(sel) ? null : sel);
  item.addEventListener('click', choose);
  item.addEventListener('dblclick', () => {
    p.host.select(sel);
    p.host.zoomToSelection();
  });
  item.addEventListener('keydown', (e) => {
    // 줄 안 보이기 체크의 Space는 체크 몫(44차 — 줄이 가로채 고르기만 되고 체크는 그대로였다)
    if (e.target !== item || extraKeys?.(e)) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose();
    }
  });
}

/** 3D 누르기 방식 막대(나무가 있으면 펼친 단계·가장 안쪽·면·모서리, 없으면 그룹·면·모서리). collapse: 모두 접기 단추도 */
function pickBar(p: TabPanel, d: SkpDoc, collapse = false): HTMLElement {
  const modeBtn = (mode: PickMode, label: string, title: string): HTMLButtonElement => {
    const b = h('button', { class: `seg-btn${d.pickMode === mode ? ' on' : ''}`, title, 'aria-pressed': d.pickMode === mode ? 'true' : 'false' }, label);
    b.addEventListener('click', () => p.host.setPickMode(mode));
    return b;
  };
  const face = modeBtn('face', '면·모서리', '누른 면 하나(넓이)나 모서리 하나(길이, 곡선이면 곡선 전체)를 고릅니다');
  const modes = d.tree
    ? [
        modeBtn('open', '펼친 단계', '모형 바로 아래부터, 펼친 그룹 안이면 그 안의 항목을 고릅니다. 3D에서 두 번 누르면 한 단계 들어갑니다'),
        modeBtn('deepest', '가장 안쪽', '누른 곳을 품은 가장 안쪽 그룹·컴포넌트를 바로 고릅니다(Alt+누르기도 같음)'),
        face,
      ]
    : [modeBtn('open', '그룹·컴포넌트', '누른 곳의 그룹·컴포넌트(밖이면 모형에 바로 놓인 형상)를 고릅니다'), face];
  const bar = h(
    'div',
    { class: 'pbar tree-bar' },
    h('span', { class: 'bar-label' }, '3D 누르기'),
    h('div', { class: 'seg-mini', role: 'group', 'aria-label': '3D에서 누를 때 고르는 것' }, ...modes),
  );
  if (collapse) {
    const btn = h('button', { class: 'mini-btn', title: '펼친 노드를 모두 접습니다(3D 고르기도 윗단계로)' }, '모두 접기');
    btn.addEventListener('click', () => p.host.collapseAll());
    btn.disabled = !d.expanded.size;
    bar.append(h('span', { class: 'spacer' }), btn);
  }
  return bar;
}

/**
 * 302차: 나무마다 쥐는 정의별 개수 표·그룹 수·그림 수 — 나무는 문서마다 새로 읽고 바꾸지 않는다. 전에는 다시 그릴 때마다(펼치기·더 보기·장면·3D 누름·찾기 비움)
 * 같은 나무로 노드를 세 번 훑고 정의 이름을 사전 순으로 다시 정렬했다(정의 수천이면 그것만 한 입력에 수십 ms)
 */
const treeTotals = new WeakMap<TreeView, { defs: { name: string; count: number }[]; groups: number; images: number }>();
function totalsOf(t: TreeView): { defs: { name: string; count: number }[]; groups: number; images: number } {
  let v = treeTotals.get(t);
  if (!v) treeTotals.set(t, (v = { defs: treeDefinitionCounts(t), groups: countKind(t, 0), images: countKind(t, 2) }));
  return v;
}

/**
 * 507차: 고른 줄이 「더 보기」 뒤에 있을 때 따로 그린 묶음(문서 → 부모 → 아이 차례 [처음, 끝)) — 3D에서 부모의 처음 200개 밖 아이를 고르면 나무에 그 줄이 없었다.
 * 앞에서부터 그 줄까지 모두 이으면 아이 수십만(504차 — 노드 50만)에서 누름 하나가 수십만 줄을 그려, 그 줄이 든 CHILD_LIMIT개만 그리고 앞·뒤는 「더 보기」로 둔다.
 * 보이는 수(childLimit)처럼 문서마다 쥐어 다시 그려도 그대로(부모마다 하나 — 다른 묶음의 줄을 고르면 그리로)
 */
const pickedRows = new WeakMap<SkpDoc, Map<number, [number, number]>>();

function renderTree(p: TabPanel, d: SkpDoc, t: TreeView): void {
  const bar = pickBar(p, d, true);

  const list = treeBox('plist tree', '그룹·컴포넌트 나무');
  const found = h('p', { class: 'hint search-note', hidden: true, 'aria-live': 'polite' });
  let rows = 0;
  // 506차: 줄 수 한도에 걸려 멈춘 부모 → 그때까지 그린 아이 수(부모마다 「더 보기」를 둔다 — 전에는 「처음 4,000줄만 … 접어 보세요」 글뿐이라 아이가 4,000을 넘는 부모는 끝까지 볼 길이 없었다)
  let rowLimit = d.childLimit.get(ROWS_KEY) ?? TREE_ROW_LIMIT;
  const stopped = new Map<number, number>();
  // 바로 놓인 형상 줄(있으면 모형 바로 아래 첫 줄 — 1단계 자리를 하나 민다)
  const loose = d.outline.find((r) => r.kind === 'loose');
  const wins = pickedRows.get(d) ?? new Map<number, [number, number]>();
  pickedRows.set(d, wins);
  /** 507차: k째에서 멈춘 부모의 남은 아이 가운데 따로 그릴 묶음(고른 노드로 가는 아이가 든 CHILD_LIMIT개, 없으면 앞서 그린 묶음). 없으면 null */
  const nearRows = (parent: number, kids: readonly number[], k: number): [number, number] | null => {
    const at = (nodePath(t, selectedNode(d, d.selection) ?? -1).find((x) => t.parent[x] === parent) ?? -1) - kids[0]!;
    let w = wins.get(parent);
    if (at >= k && !(w && at >= w[0] && at < w[1])) {
      const a = at - (at % CHILD_LIMIT);
      wins.set(parent, (w = [a, Math.min(kids.length, a + CHILD_LIMIT)]));
    }
    return w && w[1] > k ? [Math.max(w[0], k), w[1]] : null;
  };
  // box·from: 「더 보기」를 누르면 그 부모의 from째 아이부터 버튼 자리에 잇는다. 507차 — end: 그 버튼이 맡은 끝(따로 그린 묶음 앞까지), near: 따로 그린 묶음(줄 수 한도 없이)과 그 뒤
  const addChildren = (parent: number, box: ParentNode = list, from = 0, end = -1, near = false): void => {
    const kids = childrenOf(t, parent);
    const limit = near ? wins.get(parent)![1] : (d.childLimit.get(parent) ?? CHILD_LIMIT);
    const stop = end < 0 ? kids.length : end;
    // 352차: 줄마다 형제 전체 수 안 자리(inSet — 자식 1만을 200줄까지 그려도 「1만 개 중 1번째」, 「더 보기」는 다음 아이의 자리)
    const off = parent < 0 && loose ? 1 : 0;
    for (let k = from; k < stop; k++) {
      const n = kids[k]!;
      const full = !near && rows >= rowLimit;
      if (full || k >= limit) {
        if (full) stopped.set(parent, k);
        const win = end < 0 && !near ? nearRows(parent, kids, k) : null;
        const to = win ? win[0] : stop;
        // 나무 안 줄이라 treeitem(단추라 Enter·Space는 그대로 누르기)
        const more = h(
          'button',
          { class: 'mini-btn more-btn', role: 'treeitem', 'aria-level': String(t.depth[kids[k]!]!), ...inSet(k + 1 + off, kids.length + off), 'data-more': String(parent), style: `margin-left:${indent(t.depth[kids[k]!]!) + 22}px` },
          `… ${fmtCount(to - k)}개 더 보기`,
        );
        more.addEventListener('click', () => {
          // 키보드로 누른 초점은 새로 나온 첫 줄로(193차 — 로빙은 나무 상자 focusin, WCAG 2.4.3. 506차부터 버튼이 남아도 — 352차 찾은 줄 꼴: 버튼은 이은 줄 아래
          // 화면 밖으로 밀린다). 초점이 이 버튼에 없었으면 그대로
          const had = document.activeElement === more;
          // 506차: 한도에 걸린 다른 부모는 지금 자리에 멈춰 두고(늘린 줄을 누른 부모가 쓰게) 줄 수 한도를 늘린다. 다시 그려도 그대로이게 문서에 둔다
          if (!near) stopped.delete(parent);
          for (const [q, at] of stopped) d.childLimit.set(q, at);
          if (near) wins.get(parent)![1] = k + CHILD_LIMIT * 5;
          else d.childLimit.set(parent, k + CHILD_LIMIT * 5);
          d.childLimit.set(ROWS_KEY, (rowLimit = Math.max(rowLimit, rows + CHILD_LIMIT * 5)));
          // 506차: 이 버튼 자리에 새 줄만 잇는다(전에는 탭을 통째로 다시 그려, 보인 줄이 많을수록 한 번 누르기가 느렸다)
          const next = document.createDocumentFragment();
          addChildren(parent, next, k, to, near);
          more.replaceWith(next);
          p.refreshSelection();
          p.refreshVisibility();
          if (had) list.querySelector<HTMLElement>(`[data-node="${n}"]`)?.focus({ preventScroll: true });
        });
        // 따로 그린 묶음이 바로 이어지면 버튼 없이
        if (to > k) box.append(more);
        if (win) addChildren(parent, box, to, -1, true);
        return;
      }
      box.append(nodeRow(p, d, t, n, k + 1 + off, kids.length + off));
      rows++;
      if (d.expanded.has(n)) addChildren(n, box);
    }
  };
  // 찾는 글이 있으면 맞는 노드만 한 줄씩(경로와 함께), 없으면 나무
  // 507차: 찾은 줄을 고른 뒤 찾기 글을 지우면 나무의 그 줄이 보이게 굴린다(찾기 칸만 비우면 그대로)
  let picked = false;
  const fill = (typed = false): void => {
    list.innerHTML = '';
    rows = 0;
    stopped.clear();
    // 찾은 노드도 한 단계 나무 줄(같은 키로 오르내린다)
    if (normalizeQuery(d.outlineQuery)) {
      // 352차: 찾은 노드는 모두 쥐고(한도 없이) 보이는 줄만 나눠 그린다(foundShown·foundMore), 줄마다 찾은 수 안 자리
      const res = searchTree(t, d.outlineQuery, Infinity, d);
      // 557차: 모형에 바로 놓인 형상도 그 재질로 찾는다(끝줄 — 전에는 그 재질이 그룹 밖에만 쓰였으면 「찾은 항목이 없습니다」)
      const own = searchOutline(loose ? [loose] : [], d.outlineQuery, 1, d);
      const total = res.total + own.total;
      const shown = foundShown(d, total, typed);
      res.nodes.slice(0, shown).forEach((n, i) => list.append(searchRow(p, d, t, n, i + 1, total, res.why?.(n) ?? null, () => (picked = true))));
      if (shown > res.total) for (const r of own.rows) list.append(outlineRow(p, d, r, total, total, own.why(r)));
      foundMore(list, d, shown, total, fill);
      putFound(found, foundText(total, shown), typed);
    } else {
      putFound(found, null, typed);
      if (loose) list.append(outlineRow(p, d, loose, 1, t.rootCount + 1));
      addChildren(-1);
    }
    p.refreshSelection();
    p.refreshVisibility();
    roveTree(list);
    if (picked && !d.outlineQuery.trim()) {
      picked = false;
      list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
    }
  };
  fill();

  const { defs, groups, images } = totalsOf(t);
  const comps = t.count - groups - images;
  const notes: string[] = [`그룹 ${fmtCount(groups)} · 컴포넌트 ${fmtCount(comps)}${images ? ` · 그림 ${fmtCount(images)}` : ''}(모든 단계, ${t.listedDepth}단계까지).`];
  notes.push('› 버튼으로 펼치면 3D에서 누를 때도 그 안의 항목을 고릅니다. 누르면 강조, 두 번 누르면 확대합니다.');
  if (t.unlisted) notes.push(`노드가 많아 ${t.listedDepth + 1}단계부터는 목록에 넣지 않았습니다(그 안을 누르면 ${t.listedDepth}단계 항목을 고릅니다).`);
  if (d.outlineSkipped) notes.push(`모형 바로 아래 항목이 ${fmtCount(d.outlineSkipped)}개로 많아 메시를 나누지 않고, 숨기기·강조는 메시 안 구간으로 합니다.`);
  else if (t.splitDepth < t.listedDepth)
    notes.push(`그리기가 느려지지 않게 ${t.splitDepth}단계까지만 따로 메시를 나누고, 더 깊은 항목은 메시 안 구간으로 숨기고 강조합니다.`);
  if (t.runsDropped) notes.push('항목이 너무 많아 3D에서 깊은 단계를 눌러 고르지는 못합니다.');
  // 문장마다 줄을 바꿔 잇는다(번역층이 줄마다 옮긴다 — 빈칸으로 이으면 첫 문장의 틀이 뒤 문장까지 잡아 한국어로 남았다). 줄바꿈은 빈칸으로 보인다
  p.body.append(section(`그룹·컴포넌트 ${fmtCount(t.count)}개`, bar, searchBox(d, fill), hint(notes.join('\n')), found, list));
  renderDefinitions(p, d, defs, '컴포넌트 정의별 개수(모든 단계)');
}

/** 291차: 찾은 수 글 칸마다 입력이 멈춘 뒤 알릴 시계 */
const foundCalm = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
/** 291차: 칠 때 찾은 수 글이 이만큼 그대로면(입력이 멈춤) 알린다 */
const FOUND_CALM_MS = 1000;

/**
 * 291차(WCAG 4.1.3 — 알림 홍수·누락): 찾은 수 글(aria-live — null이면 숨김). 보이는 글은 곧바로 바꾸고, 글자를 칠 때(typed — 120 ms 미룸이라 전에는 한 글자마다
 * 읽는 줄이 쌓였다)는 알림을 끈 채(aria-live off) 입력이 FOUND_CALM_MS 멈추면 켜고 마디를 다시 붙여 한 번 알린다(같은 찾은 수·처음 보인 칸도 읽힘).
 * 다시 그리기·Esc 비움(typed 아님)은 알리지 않는다
 */
function putFound(el: HTMLElement, text: string | null, typed: boolean): void {
  clearTimeout(foundCalm.get(el));
  el.hidden = text === null;
  el.setAttribute('aria-live', typed ? 'off' : 'polite');
  if (text === null) return;
  el.textContent = text;
  if (typed)
    foundCalm.set(
      el,
      setTimeout(() => {
        el.setAttribute('aria-live', 'polite');
        el.replaceChildren(...el.childNodes);
      }, FOUND_CALM_MS),
    );
}

/** 구성 찾기 칸: 이름·정의·태그·재질·속성으로 거른다(글자를 칠 때마다 목록만 다시 그린다 — 찾은 수는 멈춘 뒤 알림, Esc로 지운다) */
function searchBox(d: SkpDoc, refill: (typed?: boolean) => void): HTMLElement {
  // 칸 앞 보이는 이름표(for)가 이름(250차 — WCAG 3.3.2: 전에는 자리 글만 보여 치면 사라졌고 이름은 따로 달았다). 글은 그때 자리 글·이름이던 같은 글이라
  // 이름 = 보이는 글(172차 — 2.5.3), 무엇을 찾는지는 찾기 영역 이름으로. id는 하나(패널은 하나, 찾기 칸은 구성 탭에 하나 — 다시 그려도 같은 그림)
  const find = '이름·정의·태그·재질·속성으로 찾기';
  const id = 'outline-search';
  const input = h('input', {
    id,
    class: 'search-input',
    type: 'search',
    value: d.outlineQuery,
    autocomplete: 'off',
    // 337차(입력 칸 꼴 감사 — NC 323차 꼴): iOS 자동 고침이 친 그룹·정의·태그 이름을 사전 낱말로 바꾸지 않게(spellcheck=false는 밑줄만 끈다).
    // 자동 대문자는 그대로 둔다 — 찾기가 대소문자를 가리지 않아 결과가 같다(285차)
    autocorrect: 'off',
    spellcheck: 'false',
  });
  let timer = 0;
  input.addEventListener('input', () => {
    d.outlineQuery = input.value;
    clearTimeout(timer);
    timer = window.setTimeout(() => refill(true), 120);
  });
  input.addEventListener('keydown', (e) => {
    // 285차: 화면 자판의 Enter(찾기)는 손가락 기기에서 자판만 내린다 — 찾기는 칠 때마다 걸러 두어 넣을 것이 없는데, 전에는 Enter가 아무 일도 하지 않아
    // 자판이 찾은 목록(휴대폰은 아래 시트)을 가린 채 남았다. 측정값 칸(app.ts returnFocus)과 같은 꼴, 조합 중 Enter는 입력기 몫이고 키보드·마우스 기기는 초점 그대로
    if (e.key === 'Enter') {
      if (!composing(e) && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) input.blur();
      return;
    }
    // 265차: 입력기 조합 중 Esc는 입력기 몫(전에는 조합을 끝내는 Esc가 칸을 비워 쓰던 글을 잃었다)
    if (e.key !== 'Escape' || !input.value || composing(e)) return;
    e.preventDefault();
    e.stopPropagation();
    input.value = '';
    d.outlineQuery = '';
    refill();
  });
  return h('div', { class: 'search-box', role: 'search', 'aria-label': '그룹·컴포넌트 찾기(이름·정의·태그·재질·속성)' }, h('label', { class: 'search-label', for: id }, find), input);
}

/**
 * 557차: 나무 줄과 찾은 줄이 함께 쓰는 상태 — 모형에서 숨긴 항목(기울인 이름과 「숨김」 칩)과 그릴 것이 없는 항목(흐린 글). 전에는 나무 줄에만 있어,
 * 찾은 줄에서는 숨긴 것이 보이는 것과 같은 꼴이라 눌러도 3D에 나오지 않는 까닭을 알 수 없었다. 태그가 꺼진 것·보기에서 숨긴 것은 두 줄 모두 refreshVisibility가 맞춘다
 */
function rowState(d: SkpDoc, t: TreeView, n: number): [cls: string, badge: HTMLElement | null] {
  const hiddenInModel = modelHidden(d, n);
  return [
    `${hiddenInModel ? ' model-hidden' : ''}${t.faces[n] || t.edges[n] ? '' : ' empty'}`,
    hiddenInModel ? chip('숨김', '모형에서 숨긴 항목 — "숨긴 개체 보기"를 켜면 보입니다') : null,
  ];
}

/** 찾은 노드 한 줄: 종류·이름(정의·태그)·위치 경로·면 수 — 누르면 고르고 조상을 펼친다, 두 번 누르면 확대. why: 이름·정의·태그가 아니라 재질·설명·속성으로 맞은 까닭(556차) */
function searchRow(p: TabPanel, d: SkpDoc, t: TreeView, n: number, pos: number, size: number, why: FoundBy | null, onPick: () => void): HTMLElement {
  const sel = nodeSelection(d, n);
  const name = nodeName(t, n);
  const def = nodeDefinition(t, n);
  const tag = nodeTag(t, n);
  const path = parentPath(t, n, uiName);
  const [state, badge] = rowState(d, t, n);
  const kind = t.kind[n] === 0 ? 'group' : t.kind[n] === 2 ? 'image' : 'component';
  const sub = [def && def !== name ? def : null, tag].filter(Boolean).map((x) => isolateText(x!)).join(' · ');
  const cb = keep(h('input', { type: 'checkbox', 'aria-label': mixText(mix`${nameText(name)} 보이기`), title: '보이기·숨기기' }), 'aria-label');
  cb.checked = !d.hiddenNodes.has(n);
  cb.disabled = !(isSplit(t, n) || !t.runsDropped);
  cb.addEventListener('change', () => p.host.setNodeVisible(n, cb.checked));
  cb.addEventListener('click', (e) => e.stopPropagation());
  const item = h(
    'div',
    {
      class: `prow pick trow search-row${state}`,
      role: 'treeitem',
      'aria-level': '1',
      // 352차: 찾은 수 안 자리(나눠 그려도 「찾은 N개 중 M번째」 — inSet)
      ...inSet(pos, size),
      tabindex: '0',
      'data-sel': selKey(sel),
      'data-node': String(n),
      // 이름과 경로(파일 글)
      title: `${uiName(name)}${path ? ` — ${path}` : ''}`,
      'data-i18n-keep': 'title',
    },
    // 279차: 이름·정의·경로(파일 글)는 브라우저 쪽 번역도 옮기지 않게(번역층은 .tree .name을 건너뜀 — outlineRow와 같게)
    cb,
    h('span', { class: `kind k-${kind}` }, KIND_LABEL[kind]),
    h(
      'span',
      { class: 'name', translate: 'no' },
      uiName(name),
      sub ? h('small', {}, ` ${sub}`) : null,
      whyEl(d, why),
      path ? h('small', { class: 'path' }, path) : null,
    ),
    badge,
    countEl(shapeCount(t.faces[n]!, t.edges[n]!)),
  );
  // 찾은 항목을 고르면 나무에서도 보이게(찾기를 지웠을 때) 조상을 펼친다 — 누르기와 고르기 키 모두(239차: Enter·Space로 고르면 펼치지 않아
  // 찾기를 지운 나무에서 고른 줄이 접힌 채 숨었다, WCAG 2.1.1). 키는 bindPick의 고르기와 같은 조건(줄 자신이 받은 Enter·Space)이고 고르기보다 먼저(누르기 차례와 같게)
  const reveal = (): void => {
    for (const a of nodePath(t, n).slice(0, -1)) d.expanded.add(a);
    onPick();
  };
  item.addEventListener('click', reveal);
  bindPick(p, item, d, sel, (e) => {
    if (e.key === 'Enter' || e.key === ' ') reveal();
    return false;
  });
  return item;
}

function nodeRow(p: TabPanel, d: SkpDoc, t: TreeView, n: number, pos: number, size: number): HTMLElement {
  const sel = nodeSelection(d, n);
  const depth = t.depth[n]!;
  const hasKids = t.childCount[n]! > 0;
  const open = d.expanded.has(n);
  const name = nodeName(t, n);
  const def = nodeDefinition(t, n);
  const tag = nodeTag(t, n);
  const split = isSplit(t, n);
  const [state, badge] = rowState(d, t, n);
  const more = (t.flags[n]! & NODE_MORE) !== 0;
  const label = nameText(name);
  const twisty = hasKids
    ? keep(h('button', { class: `twisty${open ? ' open' : ''}`, tabindex: '-1', 'aria-label': mixText(open ? mix`${label} 접기` : mix`${label} 펼치기`), html: icon('twisty', 14) }), 'aria-label')
    : h('span', { class: 'twisty-space', title: more ? '안쪽이 더 있지만 노드가 많아 목록에 넣지 않았습니다' : '' }, more ? '…' : '');
  if (hasKids)
    twisty.addEventListener('click', (e) => {
      e.stopPropagation();
      p.host.setExpanded(n, !open);
    });
  const canHide = split || !t.runsDropped;
  const cb = h('input', {
    type: 'checkbox',
    'aria-label': mixText(mix`${label} 보이기`),
    'data-i18n-keep': 'aria-label',
    title: canHide ? '보이기·숨기기' : '항목이 너무 많아 이 단계는 따로 숨길 수 없습니다 — 위 단계를 숨기세요',
  });
  cb.checked = !d.hiddenNodes.has(n);
  cb.disabled = !canHide;
  cb.addEventListener('change', () => p.host.setNodeVisible(n, cb.checked));
  cb.addEventListener('click', (e) => e.stopPropagation());
  const kind = t.kind[n] === 0 ? 'group' : t.kind[n] === 2 ? 'image' : 'component';
  const sub = [def && def !== name ? def : null, tag].filter(Boolean).map((x) => isolateText(x!)).join(' · ');
  const item = h(
    'div',
    {
      class: `prow pick trow${state}`,
      role: 'treeitem',
      tabindex: '0',
      'aria-level': String(depth),
      // 352차: 형제 전체 수 안 자리(자식을 CHILD_LIMIT·나무 줄 수 한도까지만 그려도 — inSet)
      ...inSet(pos, size),
      'aria-expanded': hasKids ? (open ? 'true' : 'false') : null,
      'data-sel': selKey(sel),
      'data-node': String(n),
      style: `padding-left:${indent(depth)}px`,
      // 이름(파일 글)은 그대로, 도움말만 지금 언어로("› 펼치기"를 붙인 글은 사전 틀이 없어 "{0} 펼치기"로 잘못 옮겨졌다)
      title: `${uiName(name)}${sub ? ` (${sub})` : ''} — ${uiText(hasKids ? '누르면 강조, 두 번 누르면 확대, › 펼치기' : '누르면 강조, 두 번 누르면 확대')}`,
      'data-i18n-keep': 'title',
    },
    // 279차: 이름·정의(파일 글)는 브라우저 쪽 번역도 옮기지 않게(outlineRow와 같게)
    twisty,
    cb,
    h('span', { class: `kind k-${kind}` }, KIND_LABEL[kind]),
    h('span', { class: 'name', translate: 'no' }, uiName(name), sub ? h('small', {}, ` ${sub}`) : null),
    badge,
    countEl(shapeCount(t.faces[n]!, t.edges[n]!)),
  );
  bindPick(p, item, d, sel, (e) => {
    // 351차: Alt·⌘·Ctrl과 함께인 ←·→는 펼치기·접기가 아니다(브라우저 뒤로·앞으로 — 나무 이동 treeKeys와 같게)
    if (e.altKey || e.ctrlKey || e.metaKey) return false;
    if (e.key === 'ArrowRight' && hasKids && !open) {
      e.preventDefault();
      p.host.setExpanded(n, true);
      return true;
    }
    if (e.key === 'ArrowLeft' && open) {
      e.preventDefault();
      p.host.setExpanded(n, false);
      return true;
    }
    return false;
  });
  return item;
}

/** 컴포넌트 정의별 개수 표(미리보기 그림이 있으면 옆에) */
function renderDefinitions(p: TabPanel, d: SkpDoc, defs: { name: string; count: number }[], title: string): void {
  if (!defs.length) return;
  const tbody = h('tbody');
  // 352차: 나눠 그리면 표 전체 줄 수(머리 줄 + 정의 수)와 줄마다 자리(aria-rowcount·aria-rowindex — 화면 낭독기가 DOM 줄 수 501이 아닌 전체를 읽는다). 506차: 500줄 뒤는 「… n개 더 보기」
  const cut = defs.length > DEF_ROWS;
  const add = (i: number): HTMLElement => {
    const x = defs[i]!;
    const img = componentImage(d, x.name);
    // 누르면 이 정의의 인스턴스를 모두 고른다(SketchUp 컴포넌트 창의 "인스턴스 고르기"), 두 번 누르면 그것들에 맞춰 본다
    const sel: Selection = { kind: 'definition', name: x.name };
    // 키보드·화면 읽기는 줄 안 단추(44차 — 초점 받는 줄은 역할이 "행"뿐이었다). 마우스는 줄 어디를 눌러도(단추 누르기도 줄로 올라간다)
    const name = F(x.name);
    const tr = keep(
      h(
        'tr',
        { class: 'pick', 'aria-rowindex': cut ? i + 2 : null, 'data-sel': selKey(sel), title: mixText(mix`누르면 "${name}" 인스턴스 ${fmtCount(x.count)}개를 모두 고릅니다 · 두 번 누르면 맞춰 보기`) },
        h(
          'td',
          {},
          // 279차: 정의 이름(파일 글)은 브라우저 쪽 번역도 옮기지 않게(번역층은 .def-cell을 건너뜀 — 미리보기 그림 title은 앱이 미리 옮긴 글)
          h('button', { class: 'def-cell', translate: 'no' }, img ? keep(h('img', { class: 'thumb', src: img, alt: '', loading: 'lazy', decoding: 'async', title: mixText(mix`${name} 미리보기`) })) : null, x.name),
        ),
        h('td', { class: 'num' }, fmtCount(x.count)),
      ),
    );
    bindPick(p, tr, d, sel);
    tbody.append(tr);
    return tr.querySelector('button')!;
  };
  // 이은 줄에도 고른 표시(눌림)를 맞춘다
  const more = drawList(d, DEFS_KEY, DEF_ROWS, defs.length, add, () => p.refreshSelection());
  // 320차: 표 이름은 절 제목(WCAG 1.3.1 — 머리 칸은 있어도 이름이 없어 표 목록·표에 들어갈 때 무슨 표인지 들리지 않았다). id는 그릴 때마다 차례로(문서에 하나)
  const id = `defs-${++defsSeq}`;
  // 558차: 크기·태그·재질까지 적은 목록(배율이나 태그·재질이 다르면 줄을 나눔)은 CSV로 받는다
  let csv: HTMLElement | null = null;
  if (d.tree && p.host.saveParts) {
    csv = h('button', { class: 'mini-btn', title: '정의마다 개수·크기·태그·재질을 적은 표 파일입니다. 크기나 태그·재질이 다르면 줄을 나눕니다.' }, 'CSV 받기');
    csv.addEventListener('click', () => p.host.saveParts!(() => partRows(d)));
  }
  const sec = section(
    title,
    hint('줄을 누르면 그 정의의 인스턴스를 모두 고르고, 두 번 누르면 그것들에 맞춰 봅니다.'),
    d.tree?.unlisted ? hint('목록에 넣지 않은 깊은 단계의 것은 이 개수와 CSV에 들어 있지 않습니다.') : null,
    csv ? h('div', { class: 'file-acts' }, csv) : null,
    h(
      'table',
      { class: 'ptable', 'aria-labelledby': id, 'aria-rowcount': cut ? defs.length + 1 : null },
      h('thead', {}, h('tr', { 'aria-rowindex': cut ? 1 : null }, h('th', {}, '정의'), h('th', { class: 'num' }, '개수'))),
      tbody,
    ),
    more,
  );
  sec.querySelector('h3')!.id = id;
  p.body.append(sec);
}
/** 320차: 정의 표 제목 id 차례 */
let defsSeq = 0;

function indent(depth: number): number {
  return 4 + (depth - 1) * 14;
}

function countKind(t: TreeView, kind: number): number {
  let n = 0;
  for (let i = 0; i < t.count; i++) if (t.kind[i] === kind) n++;
  return n;
}

// ───────────────────────── 선택(엔티티 정보 — 226차에 panel.ts에서 옮김) ─────────────────────────

/** 받아 둔 속성 사전 칸 조각(attrview.ts — 47차) */
let attrView: typeof import('./attrview') | null = null;
/**
 * 228차: 속성 사전 칸 조각을 받지 못했는지(거듭 그려도 다시 받지 않고 칸 자리에 알림 글 — 다시 시도가 풀고 다시 받는다).
 * 229차: 패널 tabsFail과 같은 셈 — 0 받지 못한 적 없음·1 받지 못함(다시 시도)·2 다시 시도 뒤 또 받지 못함(새로 고침)·-1 다시 시도로 받는 중
 */
let attrFail = 0;
/**
 * 228차: 속성 사전 칸 조각 받기(한 번만 — 선택 탭은 한 번 그릴 때 몸통을 두 번 그려(render·refreshSelection) 받는 동안 거듭 부르면 같은 약속, core.ts onceImport 꼴 —
 * 그것을 가져오면 첫 화면 조각의 내보내기가 하나 는다). 받지 못하면 까닭은 콘솔에 한 번·실패 깃발, 약속은 비워 다시 시도가 다시 받는다
 */
let attrLoad: Promise<typeof import('./attrview')> | null = null;
const loadAttrView = (): Promise<typeof import('./attrview')> =>
  (attrLoad ??= import('./attrview').then(
    (m) => (attrView = m),
    (err: unknown) => {
      console.error(err);
      // 313차: 끊긴 동안 받지 못한 것은 다시 시도 뒤 또 받지 못함(새로 고침)으로 세지 않는다(panel.ts needTabs와 같은 까닭)
      attrFail = attrFail < 0 && navigator.onLine !== false ? 2 : 1;
      attrLoad = null;
      throw err;
    },
  ));

/**
 * 330차(WCAG 3.1.4 약어): 화면 어디에도 풀이가 없던 정보 줄 약어의 풀이 — 칸 이름(dt)의 title로(번역층이 옮긴다).
 * GUID·정의 GUID 칸 이름, 재질 「색」 칸 값의 RGB. 글은 이 조각에(첫 화면 JS 0). 내보내지 않는다(이 조각의 내보내기는 패널이 부르는 탭 몸통 셋 — core-split)
 */
const ABBR_NOTES = {
  GUID: 'GUID: 개체마다 붙은 고유 번호(전역 고유 식별자)',
  RGB: 'RGB: 빨강·초록·파랑 세 값(0~255)',
} as const;

/**
 * 558차: 정의를 골랐으면(정의 표의 줄·「같은 정의 모두 고르기」) 그 인스턴스들의 크기·태그·재질을 함께. 모두 같으면 그 값, 다르면 몇 가지인지
 * (자세한 것은 CSV에). 전에는 놓인 수와 면 넓이 합뿐이라 크기를 보려면 하나를 따로 골라야 했다
 */
function withParts(d: SkpDoc, e: EntityInput): EntityInput {
  if (d.selection?.kind !== 'definition' || !d.tree) return e;
  const rows = partRows(d, d.selection.name);
  const extra: InfoRow[] = [];
  /** 값이 서로 다른 줄 수(같으면 그 줄로 채운다). 값을 모르는 줄(null)은 세지 않는다 */
  const put = (label: string, of: (r: PartRow) => string | null, one: (r: PartRow) => void): void => {
    const by = new Map<string, PartRow>();
    for (const r of rows) {
      const v = of(r);
      if (v !== null && !by.has(v)) by.set(v, r);
    }
    if (by.size === 1) one(by.values().next().value!);
    else if (by.size > 1) extra.push({ label, value: `${fmtCount(by.size)}가지(구성 탭 「CSV 받기」에 모두 적습니다)` });
  };
  put('크기', (r) => r.mm && r.mm.join(), (r) => Object.assign(e, { size: r.size, sizeLoose: r.loose, noise: { size: r.noise } }));
  put('태그', (r) => r.tag, (r) => (e.tag = r.tag));
  put('재질', (r) => r.materials && JSON.stringify(r.materials), (r) => {
    if (r.materials!.length) extra.push({ label: '재질', value: r.materials!.map((x) => uiName(x)).join(' · '), file: true });
  });
  e.extra = extra;
  return e;
}

/** 고른 것의 정보(SketchUp의 엔티티 정보처럼): 이름·정의·태그·재질·크기·넓이·GUID·설명·속성 사전. 고른 것이 없으면 모형 */
export function renderEntity(p: TabPanel, d: SkpDoc): void {
  const e = entityInfo(withParts(d, selectionEntity(d)), d.units, mmPerSceneUnit(d.scene.units));
  const rows = e.rows.map((r) => {
    // 앱 자리 이름이 낀 값(경로의 「(이름 없음)」 — 215차)은 그 조각만 지금 언어로 옮겨 넣는다(파일 글 줄이라 번역층은 건너뛴다 — 언어를 바꾸면 다시 그린다)
    const el = row(r.label, r.parts ? mixText(r.parts) : r.value, r.file);
    if (r.title) el.querySelector('.v')?.setAttribute('title', r.title);
    // 330차: 약어 칸 이름(GUID·정의 GUID)·앱이 만든 색 값(RGB …)의 풀이는 칸 이름 title로
    const note = r.label.endsWith('GUID') ? ABBR_NOTES.GUID : !r.file && r.value.startsWith('RGB ') ? ABBR_NOTES.RGB : null;
    if (note) el.querySelector('.k')?.setAttribute('title', note);
    return el;
  });
  // 그룹을 고른 뒤 누른 면·모서리 하나만 다시 고르기(SketchUp에서 그룹에 들어가 면을 누르는 것처럼)
  const part = partOfPick(d);
  let pickPart: HTMLElement | null = null;
  if (part) {
    pickPart = h('button', { class: 'mini-btn', title: '3D에서 누른 면 하나(넓이)나 모서리 하나(길이)만 고릅니다' }, part === 'face' ? '누른 면만 고르기' : '누른 모서리만 고르기');
    pickPart.addEventListener('click', () => p.host.selectPickedPart());
  }
  // 고른 컴포넌트와 같은 정의의 인스턴스 모두(SketchUp "인스턴스 고르기")
  const def = selectionDefinition(d, d.selection);
  let allOfDef: HTMLElement | null = null;
  if (def) {
    allOfDef = keep(
      h('button', { class: 'mini-btn', title: mixText(mix`"${F(def.name)}" 정의의 인스턴스 ${fmtCount(def.count)}개를 모두 고릅니다`) }, `같은 정의 모두 고르기(${fmtCount(def.count)}개)`),
    );
    allOfDef.addEventListener('click', () => p.host.select({ kind: 'definition', name: def.name }));
  }
  p.body.append(
    section(
      e.title,
      pickBar(p, d),
      rows.length ? h('dl', {}, ...rows) : null,
      pickPart || allOfDef ? h('div', { class: 'pbar' }, pickPart, allOfDef) : null,
      !d.selection && d.info.instances ? hint(COUNT_NOTE) : null,
      !d.selection ? hint('3D나 구성 목록에서 그룹·컴포넌트·재질을 고르면 그 정보를 보입니다. "면·모서리"로 누르면 면 하나의 넓이·모서리 하나의 길이를 봅니다.') : null,
    ),
  );
  // 속성 사전 칸은 처음 그릴 때 받는 조각(attrview.ts — 47차, 아주 긴 글 값 펼치기와 함께 첫 화면 조각에서 뗐다). 받은 뒤에는 곧바로 그린다
  if (e.dicts.length) {
    const slot = h('div');
    p.body.append(slot);
    const put = (m: typeof import('./attrview')): void => slot.replaceWith(m.attrSection(d, e));
    // 228차: 받지 못하면 칸 자리에 알림 글과 다시 시도(전에는 말없이 칸을 빼 사전이 있는 것을 몰랐다 — WCAG 3.3.1). 까닭 글은 콘솔에만
    // 229차: 다시 시도 뒤 또 받지 못했으면 칸 버튼이 새로 고침
    const fail = (): void => slot.replaceWith(...loadFail(p.body, attrFail > 1 ? null : () => ((attrFail = -1), p.rerender()), '속성 사전'));
    if (attrView) put(attrView);
    else if (attrFail > 0) fail();
    else void loadAttrView().then(put, fail);
  }
}
