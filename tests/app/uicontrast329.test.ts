/**
 * 329차: 초점 표시·UI 경계 대비 감사(WCAG 1.4.11 + 2.4.13 AAA 판단 거리 — NC 315차와 같은 주제).
 * 저시력·색약 사용자는 흐린 초점 고리·흐린 칸 테두리·색으로만 갈리는 켬 상태를 보지 못한다. styles.css 색 토큰·규칙을 읽어
 * (브라우저를 띄우지 않는 정적 셈 — 앱 색 대비 셈 도구 linecontrast.ts contrastRatio, WCAG 상대 휘도 식) 두 테마 × 보통·대비 높이기·투명도 줄이기마다
 * (가) 초점 고리(:focus-visible outline 색·패널 손잡이 막대·3D 보기 캔버스 고리 색)가 그 칸 바탕·둘레 바탕과 3:1 넘는지,
 * (나) 입력 칸 경계·체크 상자·범위 칸 채움·켠 단추(.on — aria-pressed)·고른 줄(.sel) 표시가 둘레 바탕과 3:1 넘는지(켬이 테두리 색으로만 갈리면 켬·끔 색 쌍도),
 * (다) 상태 아이콘(경고·오류 알림)·그림 단추(✕·메뉴 아이콘·펼침 화살표)·장면 탭 고른 표시·재생 중 표시가 바탕과 3:1 넘는지,
 * (라) 초점 고리 두께가 2px 넘는지(같음 포함 — 2.4.13 AAA)와 강제 색에서 초점 표시가 outline(시스템 색으로 남음)인지 본다.
 * 3D 보기 위 칸(장면 탭 줄 88%·측정 띠 94% 반투명, 측정값 칸은 493차부터 불투명)은 가장 나쁜 장면 색(흰·검은 모형 면·3D 바탕) 위에서 셈한다(315차 꼴).
 * (마) 셈 밖: 글 대비(1.4.3)·보통 화면 흐린 단추·칸 테두리(--border-soft — 리드 결정 거리 ①, 대비 높이기에서만 셈)·보통 화면 3D 위 반투명(315차 갈래 — 같은 결정 거리),
 *     코어 안(3D 보기 안 색·뷰 큐브 — 캔버스 고리는 앱이 주는 색만), site-kit 안, 모형 색(태그·재질 견본 — 색이 곧 내용), 브라우저가 그리는 체크 상자 끔 테두리·범위 칸 빈 길.
 * 어긴 쌍 목록 전체를 메시지로. 판정 표: README 개발 329차.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../../src/app/linecontrast';

const ROOT = resolve(__dirname, '../..');
const CSS = readFileSync(join(ROOT, 'src/app/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// ───────────────────────── styles.css 규칙(a11yprefs315 꼴 — 주석 뺌, @media 조건 쌓음) ─────────────────────────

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

/** 꼴: 보통·대비 높이기·투명도 줄이기(넓은 마우스 화면 — 셈하는 규칙은 화면 크기와 상관없는 색 규칙). 강제 색은 아래 소스 글 판정 */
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

/** 그 꼴에서 선택자(쉼표 목록 안이어도)의 속성 값 — 같은 선택자 규칙 가운데 뒤가 이긴다 */
function decl(sel: string, prop: string, s: Setting): string {
  let v = '';
  for (const r of RULES) if (r.sels.includes(sel) && applies(r, s) && r.body.has(prop)) v = r.body.get(prop)!;
  return v;
}

type Theme = 'dark' | 'light';
const THEMES: Theme[] = ['dark', 'light'];
/** 그 테마·꼴의 색 토큰(:root 뒤 :root[data-theme='light']) */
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
/** 색 값(#rgb·#rrggbb·rgba()·var(--x[, 대신])·color-mix(in srgb, X P%, transparent)·transparent)을 그 토큰으로 */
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
const ratio = (a: Rgba, b: Rgba): number => contrastRatio([a[0] / 255, a[1] / 255, a[2] / 255], [b[0] / 255, b[1] / 255, b[2] / 255]);
/** 테두리·outline·그림자 값 안의 색(var 하나 — 대신 값 포함) */
const lineColor = (v: string): string => /var\(--[\w-]+(?:,[^)]*)?\)/.exec(v)?.[0] ?? '';

// ───────────────────────── 쌍 표 ─────────────────────────

type Part = '(가) 초점 고리' | '(나) 경계·켬' | '(다) 상태·아이콘';
interface Pair {
  part: Part;
  what: string;
  ratio: number;
}
const NEED = 3;
const SCENE = /\/(흰 면|검은 면|3D 바탕)$/;

/** 그 테마·꼴의 대비 쌍 모두(자리는 styles.css 선택자 — 색·바탕은 그 규칙 값) */
function pairs(theme: Theme, s: Setting): Pair[] {
  const T = tokens(theme, s);
  const c = (v: string): Rgba => paint(T, v);
  const val = (sel: string, prop: string): string => {
    const v = decl(sel, prop, s);
    if (!v) throw new Error(`값 없음: ${sel} { ${prop} }`);
    return v;
  };
  const bg = (sel: string): Rgba => c(val(sel, 'background'));
  const fg = (sel: string, prop = 'color'): Rgba => c(val(sel, prop));
  const line = (sel: string, prop: string): Rgba => {
    const v = lineColor(val(sel, prop));
    if (!v) throw new Error(`선 색 없음: ${sel} { ${prop} }`);
    return c(v);
  };
  const S: Record<string, Rgba> = {
    앱: c('var(--bg)'),
    막대: c('var(--bg-bar)'),
    패널: c('var(--bg-panel)'),
    카드: c('var(--bg-elev)'),
    입력: c('var(--bg-input)'),
    마우스: c('var(--bg-hover)'),
    고른줄: over(c('var(--accent-soft)'), c('var(--bg-panel)')),
    '경고 알림': bg('.notice.warn'),
    '오류 알림': bg('.notice.error'),
    '안내 알림': bg('.notice.info'),
    '3D 바탕': bg('.stage'),
  };
  const named = (...k: string[]): [string, Rgba][] => k.map((x) => [x, S[x]!]);
  const scenes: [string, Rgba][] = [
    ['흰 면', WHITE],
    ['검은 면', BLACK],
    ['3D 바탕', S['3D 바탕']!],
  ];
  /** 3D 보기 위 반투명 칸의 바탕 — 장면 색마다 */
  const onScene = (label: string, sel: string): [string, Rgba][] => scenes.map(([n, sc]) => [`${label}/${n}`, over(bg(sel), sc)]);
  const tabs = onScene('장면 탭 줄', '.scene-tabs');
  const band = onScene('측정 띠', '.measure-bar');
  const vcb = onScene('측정값 칸', '.vcb');
  const menu: [string, Rgba][] = [
    ['메뉴 바탕', bg('.menu')],
    ['초점 바탕', bg('.menu-item:focus-visible')],
  ];

  const out: Pair[] = [];
  const vs = (part: Part, what: string, a: Rgba, bgs: [string, Rgba][]): void => {
    for (const [n, b] of bgs) out.push({ part, what: `${what} vs ${n}`, ratio: ratio(a, b) });
  };

  // (가) 초점 고리 — 바깥 고리(1px 띄움)는 둘레 바탕, 안쪽 고리는 제 바탕·둘레 테두리와
  const G: Part = '(가) 초점 고리';
  const ring = (sel: string): Rgba => line(sel, 'outline');
  vs(G, ':focus-visible', ring(':focus-visible'), [
    ...named('앱', '막대', '패널', '카드', '입력', '마우스', '고른줄', '경고 알림', '오류 알림', '안내 알림', '3D 바탕'),
    ...tabs,
    ...band,
    ...vcb,
  ]);
  vs(G, '.search-input:focus-visible(1px 안쪽)', ring('.search-input:focus-visible'), [
    ['패널', S.패널!],
    ['제 바탕', bg('.search-input')],
  ]);
  vs(G, '.menu-item:focus-visible(안쪽)', ring('.menu-item:focus-visible'), menu);
  vs(G, '.language-trigger:focus-visible', ring('.language-trigger:focus-visible'), named('막대', '앱'));
  vs(G, '.language-list button:focus-visible', ring('.language-list button:focus-visible'), [
    ['목록 바탕', bg('.language-list')],
    ['초점 바탕', bg('.language-list button:focus')],
  ]);
  vs(G, '.sc-body:focus-visible(안쪽)', ring('.sc-body:focus-visible'), [
    ['상자 바탕', bg('.sc-box')],
    ['상자 테두리', line('.sc-box', 'border')],
  ]);
  vs(G, '.resizer:focus-visible::after 막대', bg('.resizer:focus-visible::after'), named('패널', '3D 바탕'));
  // 479차: 손잡이도 둘레 2px 안쪽 고리(2.4.13 — 막대만으로는 넓이·대비 높이기 전후 대비가 모자랐다) — 투명한 손잡이 밑 바탕(패널·3D 보기)과
  vs(G, '.resizer:focus-visible(안쪽 고리)', ring('.resizer:focus-visible'), named('패널', '3D 바탕'));
  vs(G, '3D 보기 캔버스 고리 색(--v3d-focus — 코어가 2px 안쪽 outline으로 그림)', fg('.view-host', '--v3d-focus'), named('3D 바탕'));

  // (나) 입력 칸 경계·채움·켬 표시
  const N: Part = '(나) 경계·켬';
  vs(N, '.search-input 경계', line('.search-input', 'border'), [
    ['패널', S.패널!],
    ['제 바탕', bg('.search-input')],
  ]);
  // 측정값 칸 안 칸은 바탕이 둘레와 거의 같아(입력 바탕 vs 칸 바탕 1.0~1.6:1) 경계가 곧 칸 모양이다
  vs(N, '.vcb-input 경계', line('.vcb-input', 'border'), [['제 바탕', bg('.vcb-input')], ...vcb, ...band]);
  vs(N, '.vcb-input[aria-invalid] 경계', line('.vcb-input[aria-invalid]', 'border-color'), [['제 바탕', bg('.vcb-input')], ...vcb]);
  vs(N, '.attr-full 경계', line('.attr-full', 'border'), [
    ['패널', S.패널!],
    ['제 바탕', bg('.attr-full')],
  ]);
  vs(N, '체크 상자 켬 채움(accent-color)', fg("input[type='checkbox']", 'accent-color'), named('패널', '카드', '고른줄'));
  vs(N, '.sec-range 채움', fg('.sec-range', 'accent-color'), named('막대'));
  vs(N, '.cam-bar .fov-range 채움', fg('.cam-bar .fov-range', 'accent-color'), band);
  vs(N, '.tbtn.on 테두리(끔은 투명 — 막대)', line('.tbtn.on', 'border-color'), named('막대'));
  vs(N, '.mb-btn.on 테두리', line('.mb-btn.on', 'border-color'), [['제 바탕', over(c('var(--accent-soft)'), bg('.mb-btn'))], ...band]);
  vs(N, '.seg-btn.on 안쪽 테두리', line('.seg-btn.on', 'box-shadow'), [
    ['제 바탕', over(bg('.seg-btn.on'), S.패널!)],
    ['패널', S.패널!],
  ]);
  vs(N, '.ptab.on 밑줄', line('.ptab.on', 'border-bottom-color'), named('패널'));
  vs(N, '.prow.sel 왼쪽 막대', line('.prow.sel', 'box-shadow'), [
    ['제 바탕', over(bg('.prow.sel'), S.패널!)],
    ['패널', S.패널!],
  ]);
  vs(N, '.ptable tr.pick.sel 왼쪽 막대', line('.ptable tr.pick.sel', 'box-shadow'), [
    ['제 바탕', over(bg('.ptable tr.pick.sel'), S.패널!)],
    ['패널', S.패널!],
  ]);
  vs(N, 'button.scene-card.sel 테두리', line('button.scene-card.sel', 'border-color'), named('패널'));
  vs(N, '.scene-tab.on 채움', bg('.scene-tab.on'), tabs);
  // 켬·끔이 테두리 색으로만 갈리면 그 색 쌍(강조색 고리(box-shadow)로 굵기가 함께 바뀌면 색만이 아님 — 315차 대비 높이기 .mb-btn.on·늘 고리인 장면 카드)
  for (const [on, off] of [
    ['.mb-btn.on', '.mb-btn'],
    ['button.scene-card.sel', '.scene-card'],
  ] as const)
    if (!/var\(--accent\)/.test(decl(on, 'box-shadow', s))) vs(N, `${on} 테두리(켬)`, line(on, 'border-color'), [[`끔 테두리(${off})`, line(off, 'border')]]);
  // 단추·칸 테두리(--border-soft): 보통 화면은 셈 밖(결정 거리 ①), 대비 높이기에서는 3:1(315차 — 입력 칸 경계 토큰으로)
  if (s.contrast) {
    vs(N, '.mini-btn 테두리', line('.mini-btn', 'border'), [
      ['패널', S.패널!],
      ['새 판 띠', bg('.update-bar')],
    ]);
    vs(N, '.btn 테두리', line('.btn', 'border'), [
      ['처음 화면', bg('.start')],
      ['끌어 놓기 칸', bg('.dropzone')],
      ['제 바탕', bg('.btn')],
    ]);
    vs(N, '.mb-btn 테두리', line('.mb-btn', 'border'), [['제 바탕', bg('.mb-btn')], ...band]);
    vs(N, '.vcb-btn 테두리', line('.vcb-btn', 'border'), [['제 바탕', bg('.vcb-btn')], ...vcb]);
    vs(N, '.seg-mini 테두리', line('.seg-mini', 'border'), named('패널'));
    vs(N, '.language-trigger 테두리', line('.language-trigger', 'border'), named('막대'));
  }

  // (다) 상태 아이콘·그림 단추·장면 탭·재생
  const Q: Part = '(다) 상태·아이콘';
  vs(Q, '.notice.warn .notice-icon', fg('.notice.warn .notice-icon'), named('경고 알림'));
  vs(Q, '.notice.error .notice-icon', fg('.notice.error .notice-icon'), named('오류 알림'));
  vs(Q, '.icon-btn(✕ 그림 단추)', fg('.icon-btn'), named('카드', '경고 알림', '오류 알림', '안내 알림'));
  vs(Q, '.recent-del(✕)', fg('.recent-del'), [['최근 문서 칸', bg('.recent')]]);
  vs(Q, '.scene-play(▶)', fg('.scene-play'), tabs);
  vs(Q, '.scene-play.on(■ 재생 중)', fg('.scene-play.on'), tabs);
  vs(Q, '.menu-check(✓)', fg('.menu-check'), menu);
  vs(Q, '.menu-ico', fg('.menu-ico'), menu);
  vs(Q, '.twisty(펼침 화살표)', fg('.twisty'), named('패널', '마우스', '고른줄'));
  vs(Q, '.fold-ico(폴더)', fg('.fold-ico'), named('패널', '마우스', '고른줄'));
  vs(Q, '.dz-icon', fg('.dz-icon'), [['끌어 놓기 칸', bg('.dropzone')]]);
  vs(Q, '.facts .lock', fg('.facts .lock'), [['사실 줄', bg('.facts li')]]);
  vs(Q, '.bar i(진척 채움)', bg('.bar i'), [
    ['막대 길', bg('.bar')],
    ['카드', bg('.busy-card')],
  ]);
  return out;
}

const below = (ps: Pair[]): Pair[] => ps.filter((p) => p.ratio < NEED);
const show = (t: Theme, p: Pair): string => `${t}: ${p.part} ${p.what} ${p.ratio.toFixed(2)} < ${NEED}`;
const ALL = (s: Setting): { t: Theme; p: Pair }[] => THEMES.flatMap((t) => pairs(t, s).map((p) => ({ t, p })));

describe('329차 (가)(나)(다) 대비 셈 — 두 테마 × 보통·대비 높이기·투명도 줄이기', () => {
  it('시험 틀: 꼴마다 쌍을 읽는다(토큰·규칙 값이 모두 색으로 읽힘)', () => {
    for (const s of SETTINGS) for (const t of THEMES) expect(pairs(t, s).length, `${t} ${s.name}`).toBeGreaterThan(90);
  });

  it('보통: 초점 고리·상태 아이콘은 모두 3:1을 넘고, 기준 밑은 3D 보기 위 반투명 칸 위 경계뿐(315차 갈래 — 보통 화면은 사용자 결정 거리 ①)', () => {
    const all = ALL(NORMAL);
    const bad = all.filter(({ p }) => p.ratio < NEED);
    const msg = `어긴 쌍 ${bad.length}/${all.length}\n${bad.map(({ t, p }) => show(t, p)).join('\n')}`;
    expect(bad.filter(({ p }) => p.part !== '(나) 경계·켬' || !SCENE.test(p.what)).map(({ t, p }) => show(t, p)), msg).toEqual([]);
  });

  // 493차(README 329차 (2) 풀림 — WCAG 2.2 Understanding 1.4.11: 색이 여럿이면 가장 낮은 자리로 셈, 경계가 곧 입력 표시인 칸은 3:1):
  // 보통 화면에서도 3D 보기 위 측정값 칸 안 입력 경계는 가장 나쁜 장면 색 위 3:1 — 칸 바탕을 불투명으로(전에는 94% — 어두운 테마 흰 모형 면 위 2.54:1)
  it('493차 보통: 3D 보기 위 측정값 칸 안 입력 경계(.vcb-input)는 가장 나쁜 장면 색 위에서도 3:1 — 어긴 쌍 목록 전체', () => {
    const all = ALL(NORMAL).filter(({ p }) => p.what.startsWith('.vcb-input') && p.what.includes('측정값 칸/'));
    const bad = all.filter(({ p }) => p.ratio < NEED).map(({ t, p }) => show(t, p));
    expect(all.length).toBe(12);
    expect(bad, `어긴 쌍 ${bad.length}/${all.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('대비 높이기: 모든 쌍이 3:1을 넘는다 — 어긴 쌍 목록 전체', () => {
    const all = ALL(MORE);
    const bad = all.filter(({ p }) => p.ratio < NEED).map(({ t, p }) => show(t, p));
    expect(bad, `어긴 쌍 ${bad.length}/${all.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('투명도 줄이기: 모든 쌍이 3:1을 넘는다(3D 보기 위 칸이 가장 나쁜 장면 색 위에서도) — 어긴 쌍 목록 전체', () => {
    const all = ALL(CLEAR);
    const bad = all.filter(({ p }) => p.ratio < NEED).map(({ t, p }) => show(t, p));
    expect(bad, `어긴 쌍 ${bad.length}/${all.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('켬 상태: 아이콘·채움이 바뀌는 단추(장면 재생 ▶/■·메뉴 ✓)·굵기가 바뀌는 단추는 색만이 아니고, 테두리 색만 바뀌는 켬은 끔 테두리와 3:1(어긴 것 목록)', () => {
    const bad = SETTINGS.flatMap((s) => THEMES.flatMap((t) => below(pairs(t, s).filter((p) => /\(켬\) vs 끔 테두리/.test(p.what))).map((p) => `${s.name} ${show(t, p)}`)));
    expect(bad, bad.join('\n')).toEqual([]);
    // 장면 재생은 아이콘이 ▶ ↔ ■로 바뀐다(app.ts — 켬 색 쌍 1.2~1.3:1이라 아이콘 모양이 뜻을 진다)
    const app = readFileSync(join(ROOT, 'src/app/app.ts'), 'utf8');
    expect(app).toMatch(/class: `scene-play\$\{this\.sliding \? ' on' : ''\}`[\s\S]{0,400}html: icon\(this\.sliding \? 'stop' : 'play', 16\)/);
  });
});

describe('329차 (라) 초점 고리 크기 · 강제 색(소스 글)', () => {
  const normal = RULES.filter((r) => !r.media.some((m) => /forced-colors|print/.test(m)));
  /** 초점 선택자마다 마지막 outline(파일 차례 — 같은 선택자 뒤가 이긴다) */
  const last = new Map<string, string>();
  for (const r of normal)
    for (const sel of r.sels) if (sel.includes(':focus') && !sel.includes(':has(') && r.body.has('outline')) last.set(sel, r.body.get('outline')!);
  // 479차: 손잡이(.resizer)도 고리 표에 — 전에는 outline을 끄고 막대만이었다(2.4.13 AAA 판단 거리 → 풀림)
  const RINGS = [':focus-visible', '.search-input:focus-visible', '.language-trigger:focus-visible', '.language-list button:focus-visible', '.sc-body:focus-visible', '.menu-item:focus-visible', '.resizer:focus-visible'];

  it('outline 초점 고리는 표의 일곱이고 모두 2px 넘는 실선(같음 포함), outline을 끈 초점 0(479차 — 손잡이도 고리 + 막대: 넓은 화면 2px·좁은 화면 4px)', () => {
    const bad: string[] = [];
    const rings = [...last].filter(([, o]) => !/^(none|0)(\s|$)/.test(o));
    const off = [...last].filter(([, o]) => /^(none|0)(\s|$)/.test(o)).map(([sel]) => sel);
    if (JSON.stringify(rings.map(([sel]) => sel).sort()) !== JSON.stringify([...RINGS].sort())) bad.push(`고리 표 밖: ${rings.map(([sel]) => sel).join(' · ')}`);
    for (const [sel, o] of rings) {
      const [w, style] = o.split(' ');
      if (!(parseFloat(w!) >= 2) || !/px$/.test(w!) || style !== 'solid') bad.push(`${sel} { outline: ${o} } — 2px 밑이거나 실선 아님`);
    }
    if (off.length) bad.push(`outline을 끈 초점: ${off.join(' · ')}`);
    // 손잡이 막대: 넓은 화면은 6px 칸에서 양옆 2px을 뺀 세로 막대, 좁은 화면은 시트 위 4px 가로 막대
    const wide = 6 - 2 * parseFloat(decl('.resizer::after', 'inset', NORMAL).split(' ')[1]!);
    if (decl('.resizer', 'flex', NORMAL) !== '0 0 6px' || wide < 2) bad.push(`넓은 화면 손잡이 막대 ${wide}px`);
    const narrow = RULES.find((r) => r.media.some((m) => m.includes('max-width: 759.98px')) && r.sels.includes('.resizer::after') && r.body.has('height'));
    if (!narrow || parseFloat(narrow.body.get('height')!) < 2) bad.push(`좁은 화면 손잡이 막대 ${narrow?.body.get('height')}`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  // 479차: 전에는 「2.4.13(AAA) 판단 거리 — 좁은 화면 막대가 대비 높이기에서만 초점 전후 3:1 밑(dark·light 대비 높이기), 넓이도 둘레 고리 밑」을 굳혔다.
  // 근거(WCAG 2.2 Understanding 2.4.13 Focus Appearance): 초점 표시는 칸 둘레 2px 두께 넓이 이상이고 같은 화소의 초점 전후 대비가 3:1 이상.
  // 손잡이에 둘레 2px 안쪽 실선 고리(앱의 다른 초점 고리와 같은 강조색)를 더해 풂 — 고리 자리는 초점 전 투명(손잡이 밑 패널·3D 바탕)이라 전후 대비는 (가) 표의
  // 「.resizer:focus-visible(안쪽 고리) vs 패널·3D 바탕」 쌍(두 테마 × 설정마다 3:1 검사)과 같다. 막대(::after)는 그대로 둔다(끄는 중·마우스 올림 표시)
  it('2.4.13(AAA) 풀림(479차): 손잡이 초점은 둘레 2px 안쪽 실선 강조색 고리(넓이 = 둘레 2px 고리) + 가운데 막대 그대로', () => {
    const narrow = RULES.find((r) => r.media.some((m) => m.includes('max-width: 759.98px')) && r.sels.includes('.resizer::after') && r.body.has('background'));
    for (const s of SETTINGS) {
      expect(decl('.resizer:focus-visible', 'outline', s), s.name).toBe('2px solid var(--accent)');
      expect(decl('.resizer:focus-visible', 'outline-offset', s), s.name).toBe('-2px');
      expect(decl('.resizer:focus-visible::after', 'background', s), s.name).toBe('var(--accent)');
    }
    expect(narrow?.body.get('background')).toBe('var(--border-soft)');
  });

  it('강제 색: 초점 표시는 outline(시스템 색으로 남음)이거나 고대비 덩이의 시스템 색 — box-shadow·바탕만인 초점 0(판정은 forcedcolors274와 같은 꼴)', () => {
    const bad: string[] = [];
    for (const r of normal)
      for (const sel of r.sels)
        if (sel.includes(':focus') && !sel.includes(':has(') && r.body.has('box-shadow') && !r.body.has('outline')) bad.push(`${sel} { box-shadow } — 강제 색에서 지워짐`);
    const forced = RULES.filter((r) => r.media.some((m) => m.includes('forced-colors: active')));
    const kept = forced.find((r) => r.sels.includes('.resizer:focus-visible::after'))?.body.get('background');
    if (kept !== 'Highlight') bad.push(`손잡이 막대 고대비 색: ${kept}`);
    // 켠 단추·고른 줄·장면 탭·재생은 고대비 덩이에서 시스템 강조색(274차 — 테두리·그림자 색이 지워져 끈 것과 같아지므로)
    for (const sel of ['.tbtn.on', '.seg-btn.on', '.mb-btn.on', '.scene-tab.on', '.scene-play.on', '.ptab.on', '.prow.sel', '.ptable tr.pick.sel', 'button.scene-card.sel'])
      if (forced.find((r) => r.sels.includes(sel))?.body.get('background') !== 'Highlight') bad.push(`${sel} 고대비 바탕이 Highlight 아님`);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
