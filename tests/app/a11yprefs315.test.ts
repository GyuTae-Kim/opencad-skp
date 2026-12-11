/**
 * 315차: 보기 접근성 설정 견딤 감사 — 휴대폰·데스크톱 사용자가 켜 두는 「대비 증가」(prefers-contrast: more)·「투명도 줄이기」(prefers-reduced-transparency: reduce)·
 * 색 반전(inverted-colors)·데이터 절약(Save-Data·prefers-reduced-data)에서 화면이 읽히고 뜻이 맞는지(NC 301차와 같은 주제).
 * (가) 흐린 글·옅은 글·끈 단추 글·끈 줄·얇은 테두리·초점 테두리·입력 칸 경계를 두 테마에서 셈한다(앱 색 대비 셈 도구 linecontrast.ts contrastRatio — WCAG 식,
 *     글 4.5:1 · 그림·테두리 3:1). 보통 설정에서 단단한 바탕 위 글은 모두 기준을 넘고(47차) 기준 밑은 끈 것·얇은 테두리·3D 보기 위 반투명뿐임을 보고,
 *     대비 높이기 덩이에서는 모든 쌍이 기준을 넘는지 본다(어긴 쌍 목록 전체를 메시지로).
 * (나) 3D 보기 위 반투명 바탕(측정 띠 94%·장면 탭 줄 88%·걷기 조이스틱 55% — 측정값 칸은 493차부터 불투명)을 가장 나쁜 장면 색(흰·검은 모형 면·3D 바탕) 위에서 셈해
 *     투명도 줄이기에서 기준을 넘는지.
 * (다) 색 반전: 되뒤집기 덩이를 넣지 않는다(고전적 반전은 3D 캔버스·견본이 함께 뒤집혀 짝이 맞고, 스마트 반전은 실기 확인 거리 — README),
 * (라) 데이터 절약: 앱이 그 설정을 읽는 자리·앞질러 받는 링크·웹 글꼴 0(서비스 워커 미리 담기는 313차 오프라인 몫 — 사용자 결정 거리),
 * (마) 강제 색 덩이는 파일 끝 그대로(판정은 forcedcolors274), (바) 새 덩이는 움직임 줄이기 덩이 뒤·강제 색 덩이 앞 맨 위 단계 둘이고 색·불투명도·그림자·기울임만.
 * (B) deploy.yml 시험 조각 첫 단계 「PR이 같은 트리에서 이 조각들을 이미 통과했는지」(소스 글 + 가짜 gh 셸 — 작업 요약·출력은 이 시험이 만든 임시 폴더 안 파일,
 *     공용 규칙 26번). 판정 표: .runtime/r315/progress.md. JS가 이 설정 질의를 읽는 자리가 없어 jsdom 실제 앱·matchMedia 가짜는 쓰지 않는다(소스 글로 확인).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../../src/app/linecontrast';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
const CSS = read('src/app/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

// ───────────────────────── styles.css 규칙(forcedcolors274 꼴 — 주석 뺌, @media 조건 쌓음) ─────────────────────────

type Rule = { media: string[]; sels: string[]; body: Map<string, string> };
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
    else if (!head.startsWith('@')) {
      const body = new Map<string, string>();
      for (const d of inner.split(';')) {
        const c = d.indexOf(':');
        if (c > 0) body.set(d.slice(0, c).trim(), d.slice(c + 1).trim().replace(/\s+/g, ' '));
      }
      out.push({ media, sels: head.split(',').map((s) => s.trim()), body });
    }
    i = j;
  }
}
const RULES = readRules(CSS);

/** 설정: 보통·대비 높이기·투명도 줄이기(넓은 마우스 화면 — 셈하는 규칙은 화면 크기와 상관없는 색 규칙) */
type Setting = { name: string; contrast: boolean; transparency: boolean };
const NORMAL: Setting = { name: '보통', contrast: false, transparency: false };
const MORE: Setting = { name: '대비 높이기', contrast: true, transparency: false };
const CLEAR: Setting = { name: '투명도 줄이기', contrast: false, transparency: true };
const SETTINGS = [NORMAL, MORE, CLEAR];

function feature(f: string, s: Setting): boolean {
  const t = f.trim();
  if (t === 'screen' || t === 'all') return true;
  if (/^\(prefers-contrast:\s*more\)$/.test(t)) return s.contrast;
  if (/^\(prefers-reduced-transparency:\s*reduce\)$/.test(t)) return s.transparency;
  return false;
}
const matches = (q: string, s: Setting): boolean => q.split(',').some((p) => p.trim().split(/\s+and\s+/).every((f) => feature(f, s)));
const applies = (r: Rule, s: Setting): boolean => r.media.every((q) => matches(q, s));

/** 그 설정에서 선택자(쉼표 목록 안이어도)의 속성 값 — 같은 선택자 규칙 가운데 뒤가 이긴다 */
function decl(sel: string, prop: string, s: Setting): string {
  let v = '';
  for (const r of RULES) if (r.sels.includes(sel) && applies(r, s) && r.body.has(prop)) v = r.body.get(prop)!;
  return v;
}

type Theme = 'dark' | 'light';
const THEMES: Theme[] = ['dark', 'light'];
/** 그 테마·설정의 색 토큰(:root 뒤 :root[data-theme='light'] — 구체성 차례, 같은 구체성은 뒤가 이김) */
function tokens(theme: Theme, s: Setting): Record<string, string> {
  const out: Record<string, string> = {};
  const take = (sel: string): void => {
    for (const r of RULES) if (r.sels.includes(sel) && applies(r, s)) for (const [k, v] of r.body) if (k.startsWith('--')) out[k] = v;
  };
  take(':root');
  if (theme === 'light') take(":root[data-theme='light']");
  return out;
}

type Rgba = [number, number, number, number];
const WHITE: Rgba = [255, 255, 255, 1];
const BLACK: Rgba = [0, 0, 0, 1];
/** 색 값(#rgb·#rrggbb·rgba()·var(--x)·color-mix(in srgb, X P%, transparent)·transparent)을 그 토큰으로 */
function paint(T: Record<string, string>, v: string, depth = 0): Rgba {
  const t = v.trim();
  if (depth > 8) throw new Error(`토큰 고리: ${v}`);
  let m = /^var\((--[\w-]+)(?:,\s*([^)]+))?\)$/.exec(t);
  if (m) return paint(T, T[m[1]!] ?? m[2] ?? '', depth + 1);
  m = /^#([0-9a-f]{3})$/i.exec(t);
  if (m) return [0, 1, 2].map((i) => parseInt(m![1]![i]! + m![1]![i]!, 16)).concat(1) as Rgba;
  m = /^#([0-9a-f]{6})$/i.exec(t);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1]!.slice(i, i + 2), 16)).concat(1) as Rgba;
  m = /^rgba?\(([^)]+)\)$/.exec(t);
  if (m) {
    const p = m[1]!.split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0]!, p[1]!, p[2]!, p[3] ?? 1];
  }
  m = /^color-mix\(in srgb, (.+) (\d+(?:\.\d+)?)%, transparent\)$/.exec(t);
  if (m) {
    const c = paint(T, m[1]!, depth + 1);
    return [c[0], c[1], c[2], c[3] * (Number(m[2]) / 100)];
  }
  if (t === 'transparent' || t === 'none') return [0, 0, 0, 0];
  throw new Error(`색 못 읽음: ${v}`);
}
const over = (top: Rgba, bot: Rgba): Rgba => [0, 1, 2].map((i) => top[i]! * top[3] + bot[i]! * (1 - top[3])).concat(1) as Rgba;
const alpha = (c: Rgba, a: number): Rgba => [c[0], c[1], c[2], c[3] * a];
const ratio = (a: Rgba, b: Rgba): number => contrastRatio([a[0] / 255, a[1] / 255, a[2] / 255], [b[0] / 255, b[1] / 255, b[2] / 255]);
/** 테두리·outline 값 안의 색(var 하나) */
const lineColor = (v: string): string => /var\(--[\w-]+\)/.exec(v)?.[0] ?? '';
const opacity = (sel: string, s: Setting): number => (decl(sel, 'opacity', s) ? Number(decl(sel, 'opacity', s)) : 1);

// ───────────────────────── 쌍 표 ─────────────────────────

type Tag = '글' | '3D 위' | '끈 것' | '테두리' | '초점';
interface Pair {
  tag: Tag;
  what: string;
  need: number;
  ratio: number;
}

/** 그 테마·설정의 대비 쌍 모두(자리는 styles.css 선택자 — 글 색·바탕은 그 규칙 값) */
function pairs(theme: Theme, s: Setting): Pair[] {
  const T = tokens(theme, s);
  const c = (v: string): Rgba => paint(T, v);
  const S: Record<string, Rgba> = {
    앱: c('var(--bg)'),
    막대: c('var(--bg-bar)'),
    패널: c('var(--bg-panel)'),
    카드: c('var(--bg-elev)'),
    입력: c('var(--bg-input)'),
    마우스: c('var(--bg-hover)'),
    고른줄: over(c('var(--accent-soft)'), c('var(--bg-panel)')),
  };
  const text = c('var(--text)');
  const out: Pair[] = [];
  const add = (tag: Tag, what: string, fg: Rgba, bg: Rgba, need: number): void => void out.push({ tag, what, need, ratio: ratio(fg, bg) });
  const colorOf = (sel: string): Rgba => {
    const v = decl(sel, 'color', s);
    if (!v) throw new Error(`글 색 없음: ${sel}`);
    return c(v);
  };

  // (가) 단단한 바탕 위 흐린·옅은 글(4.5:1) — [선택자, 바탕]
  const solid: [string, string][] = [
    ['.statusbar', '막대'],
    ['.docname', '막대'],
    ['.start .lead', '앱'],
    ['.dz-sub', '카드'],
    ['.recent-meta', '카드'],
    ['.ptab', '패널'],
    ['.psec h3', '패널'],
    ['.search-label', '패널'],
    ['.prop-row .k', '패널'],
    ['.prow .count', '패널'],
    ['.prow .name small', '패널'],
    ['.hint', '패널'],
    ['.attr-dict > summary .count', '패널'],
    ['.prow.sel .count', '고른줄'],
    ['.prow:hover .count', '마우스'],
    ['.menu-item .menu-kind', '마우스'],
    ['kbd', '마우스'],
    ['.ex-group legend', '카드'],
    ['.ex-opt small', '카드'],
    ['.ex-status', '카드'],
    ['.sc-group h3', '카드'],
    ['.sc-note', '카드'],
    ['.ml-head', '카드'],
    ['.busy-stage', '카드'],
  ];
  for (const [sel, bg] of solid) add('글', `${sel} on ${bg}`, colorOf(sel), S[bg]!, 4.5);
  for (const sel of ['.chip', '.scene-blank']) add('글', `${sel} on 제 바탕`, colorOf(sel), c(decl(sel, 'background', s)), 4.5);

  // (나) 3D 보기 위 반투명 바탕 — 가장 나쁜 장면 색 위
  const scenes: [string, Rgba][] = [
    ['흰 면', WHITE],
    ['검은 면', BLACK],
    ['3D 바탕', c(decl('.stage', 'background', s))],
  ];
  for (const [sn, sc] of scenes) {
    const tabs = over(c(decl('.scene-tabs', 'background', s)), sc);
    const bar = over(c(decl('.measure-bar', 'background', s)), sc);
    const vcb = over(c(decl('.vcb', 'background', s)), sc);
    const stick = over(c(decl('.walk-stick', 'background', s)), sc);
    add('3D 위', `.scene-tab on 장면 탭 줄 / ${sn}`, colorOf('.scene-tab'), tabs, 4.5);
    add('3D 위', `.scene-play.on(아이콘) on 장면 탭 줄 / ${sn}`, colorOf('.scene-play.on'), tabs, 3);
    add('3D 위', `측정 띠 글(--text) on 측정 띠 / ${sn}`, text, bar, 4.5);
    add('3D 위', `.mb-sub on 측정 띠 / ${sn}`, colorOf('.mb-sub'), bar, 4.5);
    add('3D 위', `.mb-k on 측정 띠 / ${sn}`, colorOf('.mb-k'), bar, 4.5);
    add('3D 위', `.vcb-label on 측정값 칸 / ${sn}`, colorOf('.vcb-label'), vcb, 4.5);
    const knob = over(alpha(c(decl('.stick-knob', 'background', s)), opacity('.stick-knob', s)), stick);
    add('3D 위', `.stick-knob(민 방향) vs .walk-stick / ${sn}`, knob, stick, 3);
    // 끈 띠 버튼: 제 바탕(입력 칸)째 불투명도로 띠 위에
    const a = opacity('.mb-btn:disabled', s);
    add('끈 것', `.mb-btn:disabled(${a}) on 측정 띠 / ${sn}`, over(alpha(text, a), bar), over(alpha(c(decl('.mb-btn', 'background', s)), a), bar), 4.5);
    add('테두리', `.scene-tabs 테두리 vs ${sn}`, c(lineColor(decl('.scene-tabs', 'border', s))), sc, 3);
    add('테두리', `.walk-stick 테두리 vs ${sn}`, c(lineColor(decl('.walk-stick', 'border', s))), sc, 3);
  }

  // (가) 끈 단추·끈 줄(불투명도 — 투명 바탕이라 놓인 바탕 위)
  for (const [sel, bg] of [
    ['.tbtn:disabled', '막대'],
    ['.menu-item:disabled', '카드'],
    ['.mini-btn:disabled', '패널'],
  ] as const) {
    const a = opacity(sel, s);
    add('끈 것', `${sel}(${a}) on ${bg}`, over(alpha(text, a), S[bg]!), S[bg]!, 4.5);
  }
  const off = opacity('.prow.off', s);
  const offName = decl('.prow.off', 'color', s) ? colorOf('.prow.off') : text;
  add('끈 것', `.prow.off 이름(${off}) on 패널`, over(alpha(offName, off), S.패널!), S.패널!, 4.5);
  add('끈 것', `.prow.off 수(${off}) on 패널`, over(alpha(colorOf('.prow .count'), off), S.패널!), S.패널!, 4.5);

  // (가) 얇은 테두리(1.4.11 3:1 — 단추·칸·카드·메뉴·시트 손잡이는 같은 --border-soft)
  const soft = c(lineColor(decl('.mb-btn', 'border', s)));
  for (const bg of ['앱', '막대', '패널', '카드', '입력']) add('테두리', `단추·칸·카드 테두리(.mb-btn 등 --border-soft) vs ${bg}`, soft, S[bg]!, 3);

  // (가) 초점 테두리·입력 칸 경계(지금도 기준 넘음 — 대비 높이기에서 낮아지지 않는지)
  const ring = c(lineColor(decl(':focus-visible', 'outline', s)));
  for (const bg of ['앱', '막대', '패널', '카드', '입력', '마우스']) add('초점', `:focus-visible 테두리 vs ${bg}`, ring, S[bg]!, 3);
  add('초점', '.search-input 경계 vs 제 바탕(카드)', c(lineColor(decl('.search-input', 'border', s))), c(decl('.search-input', 'background', s)), 3);
  add('초점', '.search-input 경계 vs 패널', c(lineColor(decl('.search-input', 'border', s))), S.패널!, 3);
  add('초점', '.vcb-input 경계 vs 제 바탕(입력)', c(lineColor(decl('.vcb-input', 'border', s))), c(decl('.vcb-input', 'background', s)), 3);
  // 바로 가기 본문 초점(안쪽 2px)은 상자 테두리(--border)와 맞닿는다(170차) — 대비 높이기에서 --border를 올리지 않는 까닭
  add('초점', '.sc-body:focus-visible 테두리 vs .sc-box 테두리', c(lineColor(decl('.sc-body:focus-visible', 'outline', s))), c(lineColor(decl('.sc-box', 'border', s))), 3);
  return out;
}

const below = (ps: Pair[]): string[] => ps.filter((p) => p.ratio < p.need).map((p) => `[${p.tag}] ${p.what} ${p.ratio.toFixed(2)} < ${p.need}`);
const forAll = (s: Setting, keep: (p: Pair) => boolean = () => true): string[] => THEMES.flatMap((t) => below(pairs(t, s).filter(keep)).map((x) => `${t}: ${x}`));

describe('315차 (가)(나) 대비 셈 — 두 테마 × 보통·대비 높이기·투명도 줄이기', () => {
  it('시험 틀: 설정마다 쌍을 읽는다(토큰·규칙 값이 모두 색으로 읽힘)', () => {
    for (const s of SETTINGS) for (const t of THEMES) expect(pairs(t, s).length, `${t} ${s.name}`).toBeGreaterThan(60);
  });

  it('보통: 단단한 바탕 위 흐린·옅은 글·초점·입력 칸 경계는 모두 기준을 넘고(47·170차), 기준 밑은 끈 것·얇은 테두리·3D 보기 위 반투명 갈래뿐(보통 화면은 사용자 결정 거리)', () => {
    const bad = forAll(NORMAL);
    expect(bad.filter((x) => /\[(글|초점)\]/.test(x)), bad.join('\n')).toEqual([]);
    // 갈래마다 기준 밑이 남아 있다 — 대비 높이기·투명도 줄이기 덩이가 있는 까닭(보통 화면을 고치면 이 줄과 README 표를 함께 고친다)
    expect([...new Set(bad.map((x) => /\[([^\]]+)\]/.exec(x)![1]))].sort()).toEqual(['3D 위', '끈 것', '테두리']);
  });

  it('대비 높이기: 모든 쌍이 기준을 넘는다(글 4.5:1·그림·테두리 3:1) — 어긴 쌍 목록 전체', () => {
    const bad = forAll(MORE);
    expect(bad, `어긴 쌍 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('투명도 줄이기: 3D 보기 위 띠의 글·조이스틱 손잡이가 가장 나쁜 장면 색 위에서도 기준을 넘는다', () => {
    const bad = forAll(CLEAR, (p) => p.tag === '3D 위');
    expect(bad, `어긴 쌍 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('대비 높이기에서 눌린 띠 버튼은 끈 것과 색만으로 갈리지 않는다(185차 — 강조색 테두리가 끈 테두리와 3:1 아래면 굵기로), 끈 줄은 흐린 글이면 기울임(185차 꼴)', () => {
    const bad: string[] = [];
    for (const s of SETTINGS)
      for (const t of THEMES) {
        const T = tokens(t, s);
        const on = paint(T, lineColor(`x ${decl('.mb-btn.on', 'border-color', s)}`));
        const offLine = paint(T, lineColor(decl('.mb-btn', 'border', s)));
        if (ratio(on, offLine) < 3 && !/inset 0 0 0 1px var\(--accent\)/.test(decl('.mb-btn.on', 'box-shadow', s)))
          bad.push(`${t} ${s.name}: 눌린 테두리 vs 끈 테두리 ${ratio(on, offLine).toFixed(2)} — 굵기(inset 강조색) 없음`);
        if (decl('.prow.off', 'color', s) && decl('.prow.off .name', 'font-style', s) !== 'italic') bad.push(`${t} ${s.name}: 끈 줄이 흐린 글인데 이름 기울임 없음`);
      }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

describe('315차 (다)(라)(마)(바) 소스 글 — 덩이 자리·바꾸는 속성·JS가 읽는 설정', () => {
  /** 맨 위 단계 @media 머리와 자리 */
  const tops: { q: string; at: number }[] = [];
  for (let i = 0, depth = 0; i < CSS.length; i++) {
    if (CSS[i] === '{') {
      if (depth === 0) {
        const head = CSS.slice(CSS.lastIndexOf('}', i) + 1, i).trim();
        if (head.startsWith('@media')) tops.push({ q: head.slice(6).trim(), at: i });
      }
      depth++;
    } else if (CSS[i] === '}') depth--;
  }
  const NEW = /prefers-contrast|prefers-reduced-transparency/;

  it('(바)(마) 새 덩이는 맨 위 단계 둘 — 움직임 줄이기 덩이 뒤·강제 색 덩이 앞, 강제 색 덩이는 파일 끝 그대로', () => {
    const qs = tops.map((t) => t.q);
    const mine = tops.filter((t) => NEW.test(t.q));
    const motion = qs.indexOf('(prefers-reduced-motion: reduce)');
    expect(mine.map((t) => t.q)).toEqual(['(prefers-contrast: more)', '(prefers-reduced-transparency: reduce), (prefers-contrast: more)']);
    expect(qs.at(-1)).toBe('(forced-colors: active)');
    expect(mine.every((t) => qs.indexOf(t.q) > motion && qs.indexOf(t.q) < qs.length - 1)).toBe(true);
    // 다른 묶음 안에 든 이 설정 질의 0
    expect(RULES.filter((r) => r.media.length > 1 && r.media.some((m) => NEW.test(m))).map((r) => r.sels.join(', '))).toEqual([]);
  });

  it('(바) 새 덩이는 색·불투명도·그림자·기울임·색 토큰만 바꾼다(자리·크기·보이기·움직임 0 — 보통 화면 그대로)', () => {
    const allowed = /^(--border-soft|opacity|color|background|box-shadow|font-style)$/;
    const bad = RULES.filter((r) => r.media.some((m) => NEW.test(m))).flatMap((r) => [...r.body.keys()].filter((k) => !allowed.test(k)).map((k) => `${r.sels.join(', ')} { ${k} }`));
    expect(bad).toEqual([]);
    // 토큰은 다른 토큰을 가리키기만(인쇄 덩이의 밝은 토큰·두 테마를 그대로 따른다)
    const rootVals = RULES.filter((r) => r.media.some((m) => NEW.test(m)) && r.sels.some((x) => x.startsWith(':root'))).flatMap((r) => [...r.body.values()]);
    expect(rootVals.every((v) => /^var\(--[\w-]+\)$/.test(v)), rootVals.join(' · ')).toBe(true);
  });

  it('(다) 색 반전 되뒤집기 덩이 0(실기 확인 거리), (라) 데이터 절약: 앱이 읽는 자리·앞질러 받는 링크·웹 글꼴 0, JS가 이 설정 질의를 쥐지 않음', () => {
    expect(CSS).not.toMatch(/inverted-colors/);
    const app = readdirSync(join(ROOT, 'src/app')).filter((f) => f.endsWith('.ts'));
    const hits = app.filter((f) => /prefers-reduced-transparency|inverted-colors|prefers-reduced-data|saveData|Save-Data|navigator\.connection/.test(read(`src/app/${f}`)));
    expect(hits).toEqual([]);
    expect(read('index.html')).not.toMatch(/rel="(?:prefetch|preload|modulepreload|preconnect|dns-prefetch)"/);
    expect(CSS).not.toMatch(/@font-face/);
  });
});

// ───────────────────────── (B) 워크플로 ─────────────────────────

describe('315차 (B) main 배포 시험 조각: PR이 같은 트리에서 조각을 모두 통과했으면 다시 돌지 않는다(소스 글·가짜 gh 셸)', () => {
  const STEP = 'Check whether a pull request already passed these test shards on this tree';
  const FILE = read('.github/workflows/deploy.yml');
  /** 작업 하나의 글(다음 작업 머리 앞까지 — liveregion291 꼴) */
  const job = (text: string, name: string): string => {
    const i = text.indexOf(`\n  ${name}:\n`);
    if (i < 0) return '';
    const rest = text.slice(i + 1);
    const j = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/);
    return j < 0 ? rest : rest.slice(0, j + 2);
  };
  const test = job(FILE, 'test');
  const steps = test.split(/\n(?= {6}- (?:name|uses|run):)/).slice(1);
  const step = steps.find((s) => s.includes(`- name: ${STEP}\n`)) ?? '';
  /** run: | 몸통(10칸 들여 씀을 걷음) */
  const script = step
    .split('\n')
    .slice(step.split('\n').findIndex((l) => /^ {8}run: \|$/.test(l)) + 1)
    .filter((l) => /^ {10}/.test(l) || l === '')
    .map((l) => l.slice(10))
    .join('\n');

  it('조각 작업 첫 단계(push만·실패해도 배포를 막지 않음·2분), 판정이 참이면 받기·설치·vitest를 건너뜀, 권한은 읽기만 셋', () => {
    const bad: string[] = [];
    if (!step) bad.push(`test 작업에 「${STEP}」 단계 없음`);
    else {
      if (steps[0] !== step) bad.push('판정 단계가 조각 작업 첫 단계가 아님');
      for (const k of ['        id: proven\n', "        if: ${{ github.event_name == 'push' }}\n", '        continue-on-error: true\n', '        timeout-minutes: 2\n', '          GH_TOKEN: ${{ github.token }}\n', '          SHARDS: ${{ strategy.job-total }}\n'])
        if (!step.includes(k)) bad.push(`판정 단계에 「${k.trim()}」 없음`);
      for (const k of ['/commits/$GITHUB_SHA/pulls', '.merge_commit_sha == env.GITHUB_SHA', '/git/commits/$GITHUB_SHA', '/check-runs', 'echo "proven=true" >> "$GITHUB_OUTPUT"', 'Test shard runs: ', '"$GITHUB_STEP_SUMMARY"'])
        if (!script.includes(k)) bad.push(`셸에 「${k}」 없음`);
    }
    const skip = "        if: steps.proven.outputs.proven != 'true'\n";
    // 341차: npm ci는 감사·후원 글 없이(--no-audit --no-fund — tests/npmci341)
    for (const k of ['- uses: actions/checkout@v5\n', '- uses: actions/setup-node@v5\n', '- run: npm ci --no-audit --no-fund\n', '- run: npx vitest run --shard=${{ matrix.shard }}/5\n']) {
      // 단계 글은 다음 단계 앞 줄바꿈 없이 끝난다(나눔 꼴) — 끝 줄인 조건도 같은 줄로 보게 줄바꿈을 붙여 견준다
      const s = `${steps.find((x) => x.includes(k)) ?? ''}\n`;
      if (!s.includes(skip)) bad.push(`「${k.trim()}」 단계에 판정 건너뛰기 조건 없음`);
    }
    // 러너 정보는 그대로(조건 없음 — liveregion291이 ci.yml과 같은 줄을 본다)
    if (/if:/.test(steps.find((x) => x.includes('- name: Runner info\n')) ?? 'if:')) bad.push('Runner info 단계가 바뀜');
    if (!/\n {4}permissions:\n {6}contents: read\n {6}checks: read\n {6}pull-requests: read\n {4}strategy:/.test(test)) bad.push('조각 작업 권한(contents·checks·pull-requests 읽기만)');
    if (/: write/.test(test)) bad.push('조각 작업에 쓰기 권한');
    // 다른 작업에는 판정 조건 0(빌드·올리기·기준 보고서 그대로), 판정 단계는 하나
    if (FILE.split('steps.proven.outputs.proven').length - 1 !== 4) bad.push('판정 조건이 조각 작업 네 단계 밖에도 있음');
    if (FILE.split(`- name: ${STEP}`).length - 1 !== 1) bad.push('판정 단계가 하나가 아님');
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('셸: 스쿼시 병합·같은 트리·PR 머리 조각 다섯 통과일 때만 proven=true, 트리 다름·조각 실패·병합 PR 없음·열린 PR·API 실패는 까닭 한 줄과 함께 시험(가짜 gh)', () => {
    const bad: string[] = [];
    // 작업 요약·출력·부른 기록은 이 시험이 만든 임시 폴더 안 파일로(끝에 지움 — 공용 규칙 26번)
    const dir = mkdtempSync(join(tmpdir(), 'a11yprefs315-'));
    const MAIN = 'a1'.repeat(20);
    const HEAD = 'b2'.repeat(20);
    /** 가짜 gh api: 길에 따라 그 JSON을 시스템 jq로 --jq 거르개에 넣는다(gh --jq처럼 날 글자) — FAIL_ON 조각이 든 길은 실패 */
    const fakes = String.raw`
gh() {
  local path="" filter="" body=""
  echo "$*" >> "$CALLS"
  while [ $# -gt 0 ]; do
    case "$1" in
      api) ;;
      --jq) filter="$2"; shift ;;
      *) path="$1" ;;
    esac
    shift
  done
  if [ -n "$FAIL_ON" ] && [ "${"$"}{path#*$FAIL_ON}" != "$path" ]; then echo "gh: HTTP 502" >&2; return 1; fi
  case "$path" in
    */pulls) body="$PULLS" ;;
    */git/commits/"$GITHUB_SHA") body="{\"tree\":{\"sha\":\"$MAIN_TREE\"}}" ;;
    */git/commits/*) body="{\"tree\":{\"sha\":\"$HEAD_TREE\"}}" ;;
    */check-runs*) body="$CHECKS" ;;
    *) return 1 ;;
  esac
  printf '%s' "$body" | jq -r "$filter"
}
`;
    const pr = (o: Record<string, unknown> = {}): Record<string, unknown> => ({ number: 361, merged_at: '2026-12-03T12:00:00Z', merge_commit_sha: MAIN, base: { ref: 'main' }, head: { sha: HEAD }, ...o });
    const runs = (ok: string[], extra: { name: string; conclusion: string }[] = []): string =>
      JSON.stringify({ check_runs: [...ok.map((n) => ({ name: n, conclusion: 'success' })), ...extra, { name: 'validate-mobile', conclusion: 'success' }] });
    const FIVE = [1, 2, 3, 4, 5].map((k) => `test (${k}/5)`);
    let n = 0;
    const run = (env: { pulls: unknown[]; mainTree?: string; headTree?: string; checks?: string; failOn?: string }): { code: number | null; out: string; output: string; summary: string; calls: number } => {
      const k = ++n;
      const f = (x: string): string => join(dir, `${x}-${k}`);
      const r = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', fakes + script], {
        encoding: 'utf8',
        env: {
          PATH: process.env.PATH,
          GITHUB_REPOSITORY: 'owner/repo',
          GITHUB_SHA: MAIN,
          SHARDS: '5',
          PULLS: JSON.stringify(env.pulls),
          MAIN_TREE: env.mainTree ?? 'c3'.repeat(20),
          HEAD_TREE: env.headTree ?? 'c3'.repeat(20),
          CHECKS: env.checks ?? runs(FIVE),
          FAIL_ON: env.failOn ?? '',
          CALLS: f('calls'),
          GITHUB_OUTPUT: f('output'),
          GITHUB_STEP_SUMMARY: f('summary'),
        },
      });
      const got = (x: string): string => (existsSync(f(x)) ? readFileSync(f(x), 'utf8').trim() : '');
      return { code: r.status, out: r.stdout + r.stderr, output: got('output'), summary: got('summary'), calls: got('calls') ? got('calls').split('\n').length : 0 };
    };
    try {
      if (!script) bad.push('셸 몸통 없음');
      else {
        // 1. 참: proven=true 한 줄, 요약 「Test shard skipped」, API 넷
        let r = run({ pulls: [pr()] });
        if (r.code !== 0 || r.output !== 'proven=true' || !r.summary.startsWith(`Test shard skipped: pull request head ${HEAD} passed all 5 test shards`) || r.calls !== 4)
          bad.push(`참: 끝 ${r.code} · 출력 「${r.output}」 · 요약 「${r.summary}」 · 부름 ${r.calls} · ${r.out.trim()}`);
        // 2~7. 거짓: proven 0, 요약 「Test shard runs: 까닭」, 끝 0
        const no: [string, Parameters<typeof run>[0], RegExp][] = [
          ['트리 다름', { pulls: [pr()], headTree: 'd4'.repeat(20) }, /^Test shard runs: tree .* is not the pull request head .* tree /],
          ['조각 하나 실패', { pulls: [pr()], checks: runs(FIVE.slice(0, 4), [{ name: 'test (5/5)', conclusion: 'failure' }]) }, /^Test shard runs: pull request head .* passed 4 of 5 test shards$/],
          ['같은 조각 이름 둘(다른 조각 수 꼴 섞임)', { pulls: [pr()], checks: runs(['test (1/5)', 'test (1/5)', 'test (2/5)', 'test (3/5)', 'test (4/4)']) }, /passed 3 of 5 test shards$/],
          ['병합 PR 없음(직접 push)', { pulls: [] }, /^Test shard runs: no pull request merged into main as /],
          ['열린 PR·다른 커밋으로 병합된 PR', { pulls: [pr({ merged_at: null }), pr({ merge_commit_sha: 'e5'.repeat(20) }), pr({ base: { ref: 'develop' } })] }, /^Test shard runs: no pull request merged into main as /],
          ['API 실패(검사 결과)', { pulls: [pr()], failOn: 'check-runs' }, /passed unknown of 5 test shards$/],
          ['API 실패(PR 찾기)', { pulls: [pr()], failOn: '/pulls' }, /^Test shard runs: no pull request merged into main as /],
        ];
        for (const [what, env, why] of no) {
          r = run(env);
          if (r.code !== 0 || r.output !== '' || !why.test(r.summary) || r.summary.split('\n').length !== 1) bad.push(`${what}: 끝 ${r.code} · 출력 「${r.output}」 · 요약 「${r.summary}」 · ${r.out.trim()}`);
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
