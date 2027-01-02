// @vitest-environment jsdom
/**
 * 298차: 브라우저 글꼴 크기 설정 견딤 감사(NC 284·DWG 407·STEP 296차와 같은 주제).
 * 눈이 어두운 사용자는 브라우저의 최소 글꼴 크기(크롬 「글꼴 맞춤 설정 → 최소 글꼴 크기」·파이어폭스 「최소 글꼴 크기」 — px로 적은 글도 그보다 작으면 그 크기로 그린다)를
 * 16·20·24px로 두거나 기본 글꼴 크기(루트 — 크롬 「글꼴 크기 매우 크게」 24px)를 키운다. 확대(Ctrl +)와 달리 칸 크기(px)는 그대로이고 글만 커진다.
 * (가) styles.css에서 높이를 px로 못 박은 규칙(height·max-height·px line-height)마다 글 칸이면 커진 줄 높이(max(글, 최소) × line-height — 정하지 않으면 body 1.45,
 *     px 줄 높이 칸은 글 자리 max(글, 최소) × 1.2)가 칸 안 높이(height − 세로 안쪽 여백·테두리 — 단추·search 입력은 border-box)를 넘지 않는다. 글 없는 칸은 NONE,
 *     새 고정 칸이 생기면 표(TEXT·NONE)에 더해야 통과한다. 298차 고친 칸(FIXED — 높이는 같은 값의 최소 높이로, px 줄 높이는 같은 값의 비율로)은
 *     기본 설정 생김새가 같고(최소 높이 = 옛 높이 ≥ 기본 글 줄·아이콘 + 여백, 비율 × 글 = 옛 px), 부모가 칸을 늘이지 않는다(flex align-items center·블록 흐름·
 *     grid auto 줄 옆 1fr 줄 — 리드 덧붙임) — 실제 앱 틀(SkpViewerApp.mount·나무 탭)에서 그 부모 아래 놓임도 본다.
 * (나) 문자·치수 라벨(annotations.ts — 글자 수 × 글 크기로 상자를 어림, DOM을 재지 않음)은 최소 글꼴로 커진 크기로 어림해 겹친 라벨을 숨긴다(첫 그림 때 1px 글 한 줄 높이로 한 번 잼).
 * (다) 기본 글꼴 크기: 글 크기를 rem·em·%·낱말로 적은 규칙 0 — 기본 글꼴 크기 설정을 따르지 않는다(판단 — px → rem 바꿈은 사용자 결정 거리, 표에만).
 * (라) 좁은 폭(320·390)에서 큰 글로 가로 넘침이 생길 막대는 줄을 바꾸거나 안에서 굴리거나 넘침을 숨긴다.
 * jsdom은 배치를 하지 않으므로 규칙 글로 셈한다(235·241차 꼴). 판정 표: .runtime/r298/progress.md(G1~G18·N1~N5).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ViewFrame } from 'opencad-viewer3d/camera';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';
import type { Panel } from '../../src/app/panel';
import { AnnotationLabels, annotationCandidates, layoutAnnotations, prepareTexts, type AnnotationFilter, type AnnotationHost, type LayoutOptions } from '../../src/app/annotations';

const APP = resolve(__dirname, '../../src/app');
const CSS_RAW = readFileSync(resolve(APP, 'styles.css'), 'utf8');

// ───────────────────────── styles.css 규칙 읽기(235·241차 꼴) ─────────────────────────

interface Rule {
  sels: string[];
  body: string;
  media: string[];
}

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
const RULES = readRules(CSS_RAW.replace(/\/\*[\s\S]*?\*\//g, ''));

interface Form {
  name: string;
  w: number;
  h: number;
  coarse: boolean;
}
const WIDE: Form = { name: '넓은 화면(마우스 1280×800)', w: 1280, h: 800, coarse: false };
const PHONE: Form = { name: '휴대폰(손가락 390×844)', w: 390, h: 844, coarse: true };
const SMALL: Form = { name: '320px 휴대폰(손가락 320×568)', w: 320, h: 568, coarse: true };
const TABLET: Form = { name: '태블릿(손가락 1024×768)', w: 1024, h: 768, coarse: true };

function feature(f: string, m: Form): boolean {
  const q = f.trim().match(/^\(\s*([\w-]+)\s*:\s*([^)]*?)\s*\)$/);
  if (!q) return ['screen', 'all'].includes(f.trim());
  const [, k, v] = q as unknown as [string, string, string];
  if (k === 'pointer') return v === (m.coarse ? 'coarse' : 'fine');
  if (k === 'max-width') return m.w <= parseFloat(v);
  if (k === 'min-width') return m.w >= parseFloat(v);
  if (k === 'max-height') return m.h <= parseFloat(v);
  if (k === 'min-height') return m.h >= parseFloat(v);
  return false;
}
const mediaMatch = (q: string, m: Form): boolean => q.split(',').some((part) => part.split(/\s+and\s+/).every((f) => feature(f, m)));

function declsOf(body: string, out = new Map<string, string>()): Map<string, string> {
  for (const d of body.split(';')) {
    const c = d.indexOf(':');
    if (c > 0) out.set(d.slice(0, c).trim(), d.slice(c + 1).trim());
  }
  return out;
}
/** 선택자들(구체성 낮은 것부터)이 그 꼴에서 받는 선언 — 조건이 맞는 규칙을 선택자 차례·원문 차례로 덮음 */
function decls(m: Form, ...sels: string[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const sel of sels) for (const r of RULES) if (r.sels.includes(sel) && r.media.every((q) => mediaMatch(q, m))) declsOf(r.body, out);
  return out;
}
const px = (v: string | undefined): number => (v && /^-?\d+(\.\d+)?px$/.test(v) ? parseFloat(v) : 0);
const key = (r: Rule): string => [r.media.join(' and '), r.sels.join(', ')].filter(Boolean).join(' | ');
const ruleOf = (k: string): Rule | undefined => RULES.find((r) => key(r) === k);

// ───────────────────────── 높이를 px로 못 박은 규칙의 감사 표 ─────────────────────────

/** 최소 글꼴(크롬 설정 칸의 큰 쪽 셋) */
const MIN_FONTS = [16, 20, 24] as const;
/** body `font: 13px/1.45` — 줄 높이를 정하지 않은 칸이 물려받는 비율 */
const BODY_LH = 1.45;
/** 글 자리(줄 높이가 px라 줄 상자는 그대로일 때 글자가 차지하는 높이 — normal ≈ 1.2) */
const GLYPH = 1.2;
/** 높이(height·max-height)나 줄 높이를 px로 못 박은 선언 */
const FIXED_RE = /(^|[;\s])(max-)?height:\s*[\d.]+px|line-height:\s*[\d.]+px|(^|[;\s])font:\s*[\d.]+px\/[\d.]+px/;

/** 글 없는 고정 칸(아이콘·그림·막대·확인 칸·누름 자리 — 글이 커져도 칸 안 글이 없다) */
const NONE = new Set([
  // 622차: 칠하는 면의 색 네모와 부품의 그림(글 없음 — 뜻은 곁의 글)
  '.paint-chip',
  '.paint-pic svg',
  // 623차: 문의 앞모습 그림(수는 그림 안의 비례 글자이고, 같은 값이 곁의 글에 있다)
  '.hinge-pic svg',
  // 630차: 칸과 가전의 그림(〃)
  '.niche-pic svg',
  // 638차: 장의 칸과 선반의 그림(〃)
  '.inside-pic svg',
  // 624차: 라우터의 길을 그은 선의 본(글이 없다)
  '.route-look svg',
  // 620차: 그날 그 공정의 자리가 일하는 몫의 막대(탭과 종이 — 글 없음, 수는 그 아래에)
  '.lead-bar',
  // 615차: 재질의 색 점과 색을 고르는 칸, 종이의 색 네모(글 없음)
  '.pitch-chip > i',
  '.finish-dot',
  '.finish-color',
  '(pointer: coarse) | .finish-color',
  // 616차: 넣은 그림의 작은 본(탭과 종이 — 글 없음)
  '.finish-pic',
  '.pitch-chip > img',
  "input[type='checkbox'], .prow.opt > input[type='radio']",
  '.tsep',
  '.icon-btn',
  '.bar',
  '.menu-sep',
  '.swatch',
  '.thumb',
  '.model-thumb',
  '.swatch.tag',
  '.measure-bar .vcb-undo:not([hidden]), .measure-bar .vcb-redo:not([hidden])',
  '.walk-stick',
  '.stick-knob',
  "(pointer: coarse) | input[type='checkbox'], .prow.opt > input[type='radio']",
  '(max-width: 759.98px) | .resizer::after',
  '.language-trigger',
  '(max-width: 767px) | .language-trigger',
  '(pointer: coarse) | .language-trigger',
  '.mb-lockswatch',
  '.ml-copy-btn',
  '(pointer: coarse) | .icon-btn',
  '(pointer: coarse) | .sec-range',
  '(pointer: coarse) | .cam-bar .fov-range',
  '(pointer: coarse) | .apart-range',
  // 605차: 견적서에 넣을 로고(그림뿐)
  '.quote-logo > img',
  // 591차: 인쇄할 쪽의 원판과 원재 그림(그림 속 글은 그림과 함께 커지고 작아진다)
  '.print-nest .nest-sheets svg, .print-bars .nest-sheets svg',
  "(pointer: coarse) | .prow.pick > input[type='checkbox']",
  // 323차: 건너뛰기 링크가 초점이 없을 때의 1화소 자름(보이는 글 없음 — 초점이 오면 높이를 못 박지 않은 바탕 규칙 .skip-link)
  '.skip-link:not(:focus)',
  // 553차: 치수 글 뒤에서 치수선을 끊는 바탕 색 토막(글은 위 라벨 요소)
  '.anno-label.is-cut::before',
]);

/** 글 칸 셈 — font: 칸 글 크기(규칙에 없으면 물려받는 값), edge: 칸 안을 셀 때 뺄 세로 안쪽 여백·테두리 */
interface TextBox {
  row: string;
  font: number;
  edge: number;
  /** 뒤 규칙이 height를 auto로 덮음(늘어남) */
  auto?: true;
  /** 쓰는 높이는 이 선택자들(낮은 구체성부터)을 덮은 max(height, min-height) */
  cascade?: readonly string[];
  /** 보이지 않는 칸(바탕·테두리·넘침 숨김 없음) — 글이 칸 밖으로 나가도 잘리거나 이웃과 겹치지 않음 */
  open?: true;
  note: string;
}

/** 298차 뒤에도 높이를 못 박은 글 칸 — 셈이 통과해야 한다 */
const TEXT: Readonly<Record<string, TextBox>> = {
  '.titlebar': { row: 'G13', font: 15, edge: 8, note: '제목 막대(가장 큰 자식 — 로고 글 15px + 링크 안쪽 4+4, content-box)' },
  '(max-width: 759.98px) | .titlebar': { row: 'G13', font: 14, edge: 8, note: '제목 막대(좁은 화면 로고 글 14px)' },
  '(max-width: 767px) | .titlebar': { row: 'G13', font: 14, edge: 8, note: '제목 막대(767px 아래)' },
  '.btn': { row: 'G5', font: 13, edge: 2, note: '처음 화면·그림 저장 버튼' },
  '.ptab': { row: 'G6', font: 13, edge: 2, note: '패널 탭(아래 테두리 2)' },
  '(pointer: coarse) | .search-input': { row: 'G7', font: 16, edge: 2, note: '구성 찾기 칸(손가락 16px)' },
  '.twisty, .twisty-space': { row: 'G17', font: 11, edge: 0, open: true, note: '펼치기(아이콘)·빈 자리(「…」 한 자 — 보이지 않는 칸, 줄이 글 높이로 늘어남)' },
  '.mb-btn': { row: 'G8', font: 13, edge: 2, note: '띠 버튼' },
  '(pointer: coarse) | .vcb-input': { row: 'G9', font: 16, edge: 0, note: '측정값 칸(손가락 16px, content-box)' },
  '(pointer: coarse) | .vcb-btn': { row: 'G10', font: 12, edge: 2, note: '측정값 칸 버튼(손가락 — 「안내점 N ✕」 12px)' },
  '(pointer: coarse) | .menu-item': { row: 'G11', font: 13, edge: 0, auto: true, note: '메뉴 항목(손가락 40 — 뒤 규칙 height auto가 덮음)' },
  '(pointer: coarse) | .update-bar .mini-btn': { row: 'G12', font: 12, edge: 2, cascade: ['.mini-btn', '.update-bar .mini-btn'], note: '새 판 띠 버튼(손가락 — 최소 높이 44가 이김)' },
};

/** 298차 고친 칸: 높이 → 같은 값의 최소 높이(min), px 줄 높이 → 같은 값의 비율(ratio) */
interface Fixed298 {
  row: string;
  font: number;
  edge: number;
  /** 옛 높이 = 새 최소 높이(px) */
  min?: number;
  /** 기본 설정에서 칸 안 가장 큰 것(아이콘·자식 칸 — 없으면 글 줄) */
  inner?: number;
  /** 옛 px 줄 높이와 새 비율 */
  lh?: readonly [old: number, ratio: number];
  /** 칸이 놓이는 부모(실제 앱 틀) */
  parents: readonly string[];
}
const FIXED: Readonly<Record<string, Fixed298>> = {
  '.tbtn': { row: 'G1', font: 13, edge: 2, min: 32, inner: 18, parents: ['.titlebar', '.toolbar', '.tgroup'] },
  '(pointer: coarse) | .tbtn': { row: 'G1', font: 13, edge: 2, min: 38, inner: 18, parents: ['.titlebar', '.toolbar', '.tgroup'] },
  '.tgroup.seg .tbtn': { row: 'G2', font: 13, edge: 2, min: 28, inner: 18, parents: ['.tgroup'] },
  '(pointer: coarse) | .tgroup.seg .tbtn': { row: 'G2', font: 13, edge: 2, min: 34, inner: 18, parents: ['.tgroup'] },
  '.statusbar': { row: 'G3', font: 12, edge: 0, min: 26, inner: 20, parents: ['.app'] },
  '.st-warn': { row: 'G4', font: 11.5, edge: 0, min: 20, parents: ['.statusbar'] },
  '.search-input': { row: 'G7', font: 13, edge: 2, min: 30, parents: ['.search-box'] },
  '.vcb-input': { row: 'G9', font: 13, edge: 0, min: 30, parents: ['.vcb'] },
  '.vcb-btn': { row: 'G10', font: 12, edge: 2, min: 30, inner: 16, parents: ['.vcb'] },
  kbd: { row: 'G14', font: 11, edge: 0, lh: [18, 1.6364], parents: ['.menu-item', '.sc-keys'] },
  '.chip': { row: 'G15', font: 11, edge: 0, lh: [17, 1.5455], parents: ['.prow'] },
  '.kind': { row: 'G16', font: 11, edge: 0, lh: [18, 1.6364], parents: ['.prow'] },
};

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** 고정 규칙 하나의 최소 글꼴마다 넘침(줄 > 칸 안) */
function overflows(r: Rule, t: { font: number; edge: number }, H: number, pxLine: boolean): string[] {
  const out: string[] = [];
  const own = declsOf(r.body);
  const lh = own.get('line-height');
  const ratio = lh && /^[\d.]+$/.test(lh) ? parseFloat(lh) : BODY_LH;
  for (const m of MIN_FONTS) {
    const f = Math.max(t.font, m);
    const need = pxLine ? f * GLYPH : f * ratio;
    const inner = pxLine ? H : H - t.edge;
    if (need > inner + 1e-9) out.push(`최소 ${m}px — ${pxLine ? '글 자리' : '줄'} ${r1(need)} > ${pxLine ? '줄 높이' : '칸 안'} ${r1(inner)}`);
  }
  return out;
}

describe('298차 (가): 높이를 px로 못 박은 글 칸은 최소 글꼴 16·20·24px에서도 커진 줄이 칸 안에 든다(styles.css 규칙 셈)', () => {
  it('고정 규칙(height·max-height·px 줄 높이)은 모두 표에 들고, 글 칸은 셈이 통과한다 — 298차 고친 칸은 더는 못 박지 않는다', () => {
    const bad: string[] = [];
    const fixedRules = RULES.filter((r) => FIXED_RE.test(r.body));
    for (const r of fixedRules) {
      const k = key(r);
      if (NONE.has(k)) continue;
      const own = declsOf(r.body);
      const lineFixed = /^[\d.]+px$/.test(own.get('line-height') ?? '') || /^[\d.]+px\/[\d.]+px/.test(own.get('font') ?? '');
      const fx = FIXED[k];
      if (fx) {
        const H = fx.lh ? fx.lh[0] : px(own.get('height'));
        const over = overflows(r, fx, H, lineFixed);
        bad.push(`${fx.row} ${k}: 아직 ${lineFixed ? `px 줄 높이 ${H}` : `고정 높이 ${H}px`} — ${over.length ? over.join(' · ') : '셈은 통과(같은 묶음 G2 차례 때문에 함께 최소 높이로)'}`);
        continue;
      }
      const t = TEXT[k];
      if (!t) {
        bad.push(`${k}: 표 밖 고정 규칙 — 글 칸이면 TEXT에, 글이 없으면 NONE에 더한다`);
        continue;
      }
      if (t.open) {
        // 보이지 않는 칸: 넘침을 숨기지 않고 바탕은 투명·테두리는 0(마우스 올림 바탕은 아이콘 단추만)
        if (/hidden/.test(own.get('overflow') ?? '') || (own.get('background') ?? 'transparent') !== 'transparent' || (own.get('border') ?? '0') !== '0') bad.push(`${t.row} ${k}: 보이지 않는 칸이 아님`);
        continue;
      }
      if (t.auto) {
        for (const m of [PHONE, TABLET]) if (decls(m, ...r.sels).get('height') !== 'auto') bad.push(`${t.row} ${k}: ${m.name}에서 뒤 규칙이 height를 auto로 덮지 않음`);
        continue;
      }
      let H = px(own.get('height')) || px(own.get('max-height'));
      if (t.cascade) {
        const d = decls(PHONE, ...t.cascade);
        H = Math.max(px(d.get('height')), px(d.get('min-height')));
      }
      for (const o of overflows(r, t, H, lineFixed)) bad.push(`${t.row} ${k}(${t.note}): ${o}`);
    }
    // 표의 줄이 원문에 없으면(규칙이 바뀌거나 없어짐) 표를 고친다
    for (const k of [...NONE, ...Object.keys(TEXT)]) if (!ruleOf(k)) bad.push(`${k}: 표에 있으나 원문에 없음`);
    expect(bad, `어긴 것 ${bad.length}줄`).toEqual([]);
    expect(fixedRules.length).toBe(NONE.size + Object.keys(TEXT).length);
  });

  it('298차 고친 칸: 기본 설정(최소 글꼴 없음) 생김새 그대로 — 최소 높이 = 옛 높이 ≥ 기본 글 줄·아이콘 + 여백, 줄 높이 비율 × 글 = 옛 px', () => {
    const bad: string[] = [];
    for (const [k, fx] of Object.entries(FIXED)) {
      const r = ruleOf(k);
      if (!r) {
        bad.push(`${fx.row} ${k}: 규칙 없음`);
        continue;
      }
      const d = declsOf(r.body);
      if (fx.min !== undefined) {
        if (d.has('height') || px(d.get('min-height')) !== fx.min) bad.push(`${fx.row} ${k}: height ${d.get('height') ?? '-'} · min-height ${d.get('min-height') ?? '-'}(최소 높이 ${fx.min}px만이어야)`);
        const content = Math.max(fx.font * BODY_LH, fx.inner ?? 0) + fx.edge;
        if (content > fx.min) bad.push(`${fx.row} ${k}: 기본 내용 ${r1(content)} > ${fx.min} — 기본 설정에서도 커짐`);
      }
      if (fx.lh) {
        const [old, ratio] = fx.lh;
        const v = d.get('line-height') ?? d.get('font')?.match(/^[\d.]+px\/([\d.]+)\s/)?.[1];
        if (v !== String(ratio)) bad.push(`${fx.row} ${k}: 줄 높이 ${v ?? '-'}(${ratio}이어야)`);
        if (Math.abs(fx.font * ratio - old) > 0.01) bad.push(`${fx.row} ${k}: ${fx.font} × ${ratio} = ${fx.font * ratio} ≠ 옛 ${old}px`);
      }
    }
    expect(bad, `어긴 것 ${bad.length}줄`).toEqual([]);
  });

  it('리드 덧붙임: 최소 높이로 바꾼 칸의 부모는 칸을 늘이지 않는다 — flex는 align-items center, 찾기 칸은 블록 흐름, 상태 막대는 grid auto 줄(옆 1fr 줄이 남는 높이를 가짐)', () => {
    for (const m of [WIDE, PHONE, SMALL, TABLET]) {
      for (const p of ['.titlebar', '.toolbar', '.tgroup', '.statusbar', '.vcb']) expect(decls(m, p).get('align-items'), `${m.name} ${p}`).toBe('center');
      // 늘이는 align-self를 칸에 따로 주지 않음
      for (const s of ['.tbtn', '.tgroup.seg .tbtn', '.st-warn', '.vcb-input', '.vcb-btn', '.search-input']) expect(decls(m, s).get('align-self'), `${m.name} ${s}`).toBeUndefined();
      const box = decls(m, '.search-box');
      expect([box.get('display'), box.get('align-items')], `${m.name} .search-box`).toEqual([undefined, undefined]);
      const app = decls(m, '.app');
      expect([app.get('display'), app.get('grid-template-rows')], `${m.name} .app`).toEqual(['grid', 'auto auto minmax(0, 1fr) auto']);
      // 손가락·좁은 화면 규칙이 바꾼 칸에 다시 height를 못 박지 않음(찾기 칸·측정값 칸·측정값 버튼 손가락 높이는 셈 통과 — TEXT)
      for (const s of ['.tbtn', '.tgroup.seg .tbtn', '.statusbar', '.st-warn']) expect(decls(m, s).get('height'), `${m.name} ${s}`).toBeUndefined();
    }
  });
});

// ───────────────────────── 실제 앱 틀: 고친 칸이 셈한 부모 아래 ─────────────────────────

type Inner = { doc: SkpDoc | null; panel: Panel };
const roots: HTMLElement[] = [];
const stubMedia = (m: Form): void => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: mediaMatch(q, m), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }));
};

describe('298차 (가): 실제 앱 틀에서 고친 칸은 늘이지 않는 부모 아래에 놓인다', () => {
  // 공용 5번: 앱이 기다리지 않고 받는 나무 탭 조각을 미리(맨 위 곁효과 없는 모듈)
  beforeAll(async () => {
    await import('../../src/app/infotab');
  });

  afterEach(() => {
    for (const r of roots.splice(0)) r.remove();
    vi.unstubAllGlobals();
  });

  it.each([WIDE, PHONE])('$name: 도구·제목 막대 단추·상태 막대·측정값 칸·찾기 칸·칩의 부모', async (m) => {
    stubMedia(m);
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    roots.push(root);
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    const a = app as unknown as Inner;
    const bytes = sampleSkpBytes(undefined, (s) => s);
    const d = createDoc(SAMPLE_NAME, bytes.length, { scene: skpToScene(bytes, { name: SAMPLE_NAME, outline: true }), ms: 12 });
    a.doc = d;
    d.panelTab = 'outline';
    a.panel.show(d);
    // 나무 탭 몸통은 나눠 받는 조각(infotab — 아래 beforeAll이 미리 받음): 찾기 칸이 생길 때까지 마감 안에서 기다린다(공용 13번)
    await vi.waitFor(
      () => {
        if (!root.querySelector('.search-input')) throw new Error('나무 탭 찾기 칸이 아직 없음');
      },
      { timeout: 5000, interval: 10 },
    );
    const bad: string[] = [];
    const under = (sel: string, parents: readonly string[], least = 1): void => {
      const els = [...root.querySelectorAll(sel)];
      if (els.length < least) bad.push(`${sel}: ${els.length}개(${least}개 넘게 있어야)`);
      for (const el of els) if (!el.parentElement?.matches(parents.join(', '))) bad.push(`${sel} 부모 ${el.parentElement?.className ?? '-'}(${parents.join('·')}이어야)`);
    };
    under('.tbtn', FIXED['.tbtn']!.parents, 10);
    under('.tgroup.seg .tbtn', FIXED['.tgroup.seg .tbtn']!.parents, 4);
    under('.st-warn', FIXED['.st-warn']!.parents);
    under('.vcb-input', FIXED['.vcb-input']!.parents);
    under('.vcb-btn', FIXED['.vcb-btn']!.parents, 3);
    under('.search-input', FIXED['.search-input']!.parents);
    under('.chip, .kind', FIXED['.chip']!.parents, 0);
    // 상태 막대는 .app grid의 넷째 흐름 칸(네 줄 auto auto minmax(0, 1fr) auto의 마지막 auto 줄) — 끌기 덮개(fixed)·파일 입력(숨김)은 grid 칸이 아님
    const flow = [...root.children].filter((el) => !el.matches('.dropcover, input[type=file]'));
    expect(flow.map((el) => el.className.split(' ')[0])).toEqual(['titlebar', 'toolbar', 'workspace', 'statusbar']);
    expect(bad, `어긴 것 ${bad.length}줄`).toEqual([]);
  });
});

// ───────────────────────── 542차: 언어·폭마다 다른 글 폭에 맞는 막대·띠·풀이 ─────────────────────────

/**
 * 542차: 빌드한 앱을 Chrome으로 열어 센 것 — 보기 도구 막대가 1000~1900px 창에서 다섯 언어 모두 넘쳐 끝 단추(보기 설정·패널)가 화면 밖,
 * 휴대폰 걷기 조이스틱이 영어·독일어 카메라 띠와 겹침(한국어 줄 수로 잰 자리), 말줄임된 나무 줄 이름·첫 화면 상태 막대에 풀이 없음.
 * jsdom은 배치를 하지 않으므로 막대 폭(scrollWidth·clientWidth)·띠 높이는 흉내 낸다(한 줄 폭은 대략의 수 — 단계를 고르는 길만 본다)
 */
describe('542차: 보기 도구 막대 단계·카메라 띠 위 조이스틱·말줄임 풀이는 지금 화면의 글로 정한다', () => {
  type App = {
    doc: SkpDoc | null;
    panel: Panel;
    viewer: unknown;
    walking: boolean;
    stick: { el: HTMLElement };
    els: { toolbar: HTMLElement; camBar: HTMLElement; camText: HTMLElement; stMain: HTMLElement };
    refreshCamBar(): void;
  };
  const STEPS = ['fit1', 'fit2', 'fit3', 'fit4'];
  const undo: (() => void)[] = [];
  let width = 1920;
  let dispose: (() => void) | undefined;

  const mount = (path: string, m: Form): { root: HTMLElement; a: App } => {
    stubMedia(m);
    const own = Object.getOwnPropertyDescriptor(window, 'innerWidth');
    Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => width });
    undo.push(() => (own ? Object.defineProperty(window, 'innerWidth', own) : Reflect.deleteProperty(window, 'innerWidth')));
    history.replaceState(null, '', path);
    const root = document.body.appendChild(document.createElement('div'));
    roots.push(root);
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    return { root, a: app as unknown as App };
  };

  beforeAll(async () => {
    await import('../../src/app/infotab');
  });
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    for (const f of undo.splice(0).reverse()) f();
    for (const r of roots.splice(0)) r.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    history.replaceState(null, '', '/');
  });

  it('도구 막대: 한 줄에 들 때까지만 한 단계씩, 창 폭·언어가 바뀌면 처음부터 다시 재고 높이만 바뀌면 재지 않는다', () => {
    /** 단계마다 한 줄에 필요한 폭(넷째는 줄을 바꿔 넘치지 않음)과 다른 언어의 늘어난 폭 */
    const need = [1600, 1500, 1350, 1177];
    let longer = 0;
    let reads = 0;
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function (this: Element) {
      if (!this.matches('.toolbar')) return 0;
      reads++;
      const on = STEPS.filter((s) => this.classList.contains(s)).length;
      return on < 4 ? Math.max(width, need[on]! + longer) : width;
    });
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
      return this.matches('.toolbar') ? width : 0;
    });
    width = 1440;
    const { root, a } = mount('/opencad-skp/', WIDE);
    const steps = (): number => STEPS.filter((s) => a.els.toolbar.classList.contains(s)).length;
    const got: [string, number][] = [['처음 1440', steps()]];
    for (const w of [1920, 1600, 1599, 1400, 1200, 1100, 1920]) {
      width = w;
      window.dispatchEvent(new Event('resize'));
      got.push([`폭 ${w}`, steps()]);
    }
    width = 1440;
    window.dispatchEvent(new Event('resize'));
    longer = 200;
    root.dispatchEvent(new CustomEvent('languagechange', { detail: 'de' }));
    got.push(['1440에서 긴 언어', steps()]);
    longer = 0;
    root.dispatchEvent(new CustomEvent('languagechange', { detail: 'ko' }));
    got.push(['1440에서 한국어로', steps()]);
    expect(got).toEqual([
      ['처음 1440', 2],
      ['폭 1920', 0],
      ['폭 1600', 0],
      ['폭 1599', 1],
      ['폭 1400', 2],
      ['폭 1200', 3],
      ['폭 1100', 4],
      ['폭 1920', 0],
      ['1440에서 긴 언어', 3],
      ['1440에서 한국어로', 2],
    ]);
    // 휴대폰 주소 막대처럼 높이만 바뀐 창은 다시 재지 않는다
    reads = 0;
    window.dispatchEvent(new Event('resize'));
    expect(reads).toBe(0);
  });

  it('도구 막대 규칙: 단계마다 숨기는 글이 있고, 글 숨김을 창 크기로 정한 규칙은 휴대폰(폭 760px 미만·가로) 하나뿐', () => {
    for (const s of ['.toolbar.fit1 .compact .lbl', '.toolbar.fit2 .seg .lbl', '.toolbar.fit3 .lbl', '.toolbar.fit4 .tsep']) expect(decls(WIDE, s).get('display'), s).toBe('none');
    expect([decls(WIDE, '.toolbar.fit4').get('flex-wrap'), decls(WIDE, '.toolbar.fit4').get('overflow-x')]).toEqual(['wrap', 'visible']);
    const byWidth = RULES.filter((r) => r.media.some((q) => /max-width/.test(q)) && r.sels.some((s) => /\.toolbar\b.*\.lbl/.test(s)) && declsOf(r.body).get('display') === 'none');
    expect(byWidth.map((r) => r.media.join(' and '))).toEqual(['(max-width: 759.98px), (pointer: coarse) and (max-height: 499.98px)']);
  });

  it('영어 화면: 카메라 띠 안내는 넣을 때 이미 영어라 조이스틱을 그 줄 수로 띠 위에 두고, 첫 화면 상태 막대·나무 줄은 말줄임돼도 풀이로 다 읽는다', async () => {
    width = 390;
    const { root, a } = mount('/opencad-skp/en/', PHONE);
    dispose = await installLocalization(root);
    const HANGUL = /[가-힣]/;
    // 첫 화면 상태 막대(문서 없음): 풀이 = 보이는 글
    await vi.waitFor(() => expect(a.els.stMain.textContent).toMatch(/^Once a file is opened/), { timeout: 5000, interval: 10 });
    expect(a.els.stMain.title).toBe(a.els.stMain.textContent);

    // 나무 탭: 모형에 바로 놓인 형상 줄(말줄임)
    const bytes = sampleSkpBytes(undefined, (s) => s);
    const d = createDoc(SAMPLE_NAME, bytes.length, { scene: skpToScene(bytes, { name: SAMPLE_NAME, outline: true }), ms: 12 });
    a.doc = d;
    d.panelTab = 'outline';
    a.panel.show(d);
    const rows = await vi.waitFor(
      () => {
        const found = [...root.querySelectorAll<HTMLElement>('.prow.pick[role=treeitem]')].filter((r) => r.querySelector('.name'));
        if (!found.length) throw new Error('나무 탭 줄이 아직 없음');
        return found;
      },
      { timeout: 5000, interval: 10 },
    );
    // 이름은 화면에 보이는 그대로(파일이 적은 이름은 옮기지 않음), 누르는 법은 영어로
    for (const r of rows) {
      const name = r.querySelector('.name')!.firstChild!.textContent!;
      expect(r.title.startsWith(name), `풀이 「${r.title}」에 이름 「${name}」`).toBe(true);
      expect(r.title).toMatch(/ — Press to highlight, double-press to zoom in(?:, › to expand)?$/);
    }
    expect(rows.map((r) => r.title)).toContain('Geometry placed directly on the model — Press to highlight, double-press to zoom in');

    // 걷기 안내: 띠 높이는 지금 든 글로(한국어 100px, 영어는 한 줄 더 — 116px)
    a.viewer = { fov: 35, getProjection: () => 'perspective', setViewCubeSize: () => undefined, viewCubeSize: 0 };
    a.walking = true;
    a.els.camBar.hidden = false;
    Object.defineProperty(a.els.camBar, 'offsetHeight', { configurable: true, get: () => (HANGUL.test(a.els.camText.querySelector('.mb-sub')?.textContent ?? '') ? 100 : 116) });
    a.refreshCamBar();
    expect([a.els.camText.querySelector('.mb-sub')!.textContent!.match(HANGUL), a.stick.el.hidden, a.stick.el.style.bottom]).toEqual([null, false, '138px']);
    a.viewer = null;
  });
});

// ───────────────────────── (나) 문자·치수 라벨 어림 ─────────────────────────

const FILTER: AnnotationFilter = { texts: true, dimensions: true, hiddenTags: new Set<string>(), isNodeHidden: null, showHidden: false, section: null };
const FRAME = { width: 800, height: 600 } as unknown as ViewFrame;
/** 화면 고정 글 둘(7.5pt = 10px, 세 글자) — 10px 어림 상자(높이 14)는 24px 떨어져 겹치지 않고, 24px 글(높이 30.8)이면 겹친다 */
const TWO = [
  { text: '가나다', screen: [0.1, 0.1], font: { pointSize: 7.5 } },
  { text: '라마바', screen: [0.1, 0.14], font: { pointSize: 7.5 } },
];
const MIN24: LayoutOptions & { minPx?: number } = { minPx: 24 };

describe('298차 (나): 문자·치수 라벨은 브라우저 최소 글꼴로 커진 크기로 상자를 어림해 겹친 라벨을 숨긴다', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('배치(layoutAnnotations): 최소 글꼴이 없으면 그대로 둘, 24px면 아래 라벨이 위 라벨과 겹쳐 숨고 그리는 글 크기도 24px', () => {
    const items = prepareTexts(TWO);
    const cand = annotationCandidates(items, FILTER);
    const plain = layoutAnnotations(items, cand, FRAME, {});
    expect(plain.map((p) => [p.item, p.px])).toEqual([
      [0, 10],
      [1, 10],
    ]);
    const big = layoutAnnotations(items, cand, FRAME, MIN24);
    expect(
      big.map((p) => [p.item, p.px, r1(p.box.h)]),
      '최소 글꼴 24px — 겹친 라벨 숨김(어긴 것: 10px로 어림해 둘 다 놓음)',
    ).toEqual([[0, 24, 30.8]]);
  });

  it('라벨 층(AnnotationLabels): 첫 그림 때 1px 글 한 줄의 높이로 최소 글꼴을 한 번 재어 쓴다 — 잰 값이 1 이하(설정 없음·jsdom)면 그대로', () => {
    const host = (): AnnotationHost => ({ labels: document.body.appendChild(document.createElement('div')), set: () => undefined, invalidate: () => undefined }) as unknown as AnnotationHost;
    // 설정 없음(jsdom offsetHeight 0)
    const h0 = host();
    const plain = new AnnotationLabels(h0);
    plain.setData(TWO, [], 'mm');
    plain.painter(FRAME);
    expect(plain.placements.length).toBe(2);
    plain.dispose();
    h0.labels.remove();
    // 최소 글꼴 24px: 1px 글(줄 높이 1)이 24px 높이로 그려진다
    let probes = 0;
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.style.fontSize !== '1px') return 0;
      probes++;
      return 24;
    });
    const h1 = host();
    const big = new AnnotationLabels(h1);
    big.setData(TWO, [], 'mm');
    big.painter(FRAME);
    big.painter(FRAME);
    const shown = [...h1.labels.querySelectorAll<HTMLElement>('.anno-label')].filter((el) => el.style.display !== 'none');
    expect(
      [big.placements.length, shown.map((el) => el.style.fontSize), probes, h1.labels.querySelectorAll('div:not(.anno-layer):not(.anno-label)').length],
      '[놓은 라벨, 그린 글 크기, 잰 번, 남은 잼 칸] — 어긴 것: 10px로 어림해 겹친 둘을 놓음',
    ).toEqual([1, ['24px'], 1, 0]);
    big.dispose();
    h1.labels.remove();
  });
});

// ───────────────────────── (다)·(라) 판단 기록 ─────────────────────────

describe('298차 (다)(라): 기본 글꼴 크기 설정·좁은 폭 가로 넘침(규칙 셈 — 판단 기록)', () => {
  it('(다) 글 크기는 모두 px — rem·em·%·낱말(medium 등) 0이라 기본 글꼴 크기(루트) 설정을 따르지 않는다(판단: px → rem은 사용자 결정 거리), 쪽 글 13px/1.45', () => {
    const sizes = RULES.flatMap((r) => {
      const d = declsOf(r.body);
      const fs = d.get('font-size');
      const f = d.get('font')?.split(/\s+/).find((t) => /^[\d.]+[a-z%]+(\/|$)/.test(t))?.replace(/\/.*/, '');
      return [fs, f].filter((v): v is string => !!v && v !== 'inherit');
    });
    expect(sizes.filter((v) => !/^[\d.]+px$/.test(v))).toEqual([]);
    expect(sizes.length).toBeGreaterThan(60);
    expect(declsOf(RULES.find((r) => r.sels.includes('body'))!.body).get('font')).toBe('13px/1.45 var(--font)');
  });

  it('(라) 320·390px 손가락 화면에서 큰 글로 넓어질 막대는 줄을 바꾸거나(도구 막대·패널 탭·띠 단추·측정값 칸) 안에서 굴리거나(장면 탭) 넘침을 숨기고(상태 막대), 메뉴는 화면 폭 안', () => {
    for (const m of [PHONE, SMALL]) {
      expect(decls(m, '.toolbar').get('flex-wrap'), m.name).toBe('wrap');
      expect(decls(m, '.ptabs').get('flex-wrap'), m.name).toBe('wrap');
      expect(decls(m, '.cam-bar .mb-acts').get('flex-wrap'), m.name).toBe('wrap');
      expect(decls(m, '.vcb', '.measure-bar .vcb').get('flex-wrap'), m.name).toBe('wrap');
      expect(decls(m, '.scene-list').get('overflow-x'), m.name).toBe('auto');
      expect(decls(m, '.statusbar').get('overflow'), m.name).toBe('hidden');
      expect(decls(m, '.menu').get('max-width'), m.name).toBe('calc(100vw - 16px)');
      expect(decls(m, '.measure-bar').get('max-width'), m.name).toBe('calc(100% - 16px)');
      // 좁은 폭 도구 막대·제목 막대 단추는 이름표를 숨긴다(아이콘만 — 글이 커져도 넓어지지 않음)
      expect(decls(m, '.toolbar .lbl').get('display'), m.name).toBe('none');
      expect(decls(m, '.titlebar .lbl').get('display'), m.name).toBe('none');
    }
  });
});

afterAll(() => {
  for (const r of roots.splice(0)) r.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
