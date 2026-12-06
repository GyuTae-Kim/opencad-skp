/**
 * 325차: 화면 방향 감사(WCAG 1.3.4 — NC 311·STEP 322차와 같은 주제, 280차 wcag22new280 「1.3.4 정적」을 잇는다).
 * 기준: 기기를 한 방향으로만 둘 수 있는 사람(휠체어에 붙인 태블릿 등)은 화면을 돌릴 수 없다 — 앱이 한 방향만 받거나 한 방향에서 핵심 칸이 사라지면 쓸 수 없다.
 * (가) 방향 잠금 0(매니페스트 orientation·screen.orientation.lock·「돌리세요」), (나) 방향 질의로 숨기는 칸 0,
 * (다) 휴대폰 가로(짧은 높이 360~430·넓이 740~932 — 손가락 기기)에서 3D 보기·패널 몸통 높이가 0에 가깝지 않다,
 * (라) 태블릿 두 방향(768×1024·1024×768)에서 넓은·좁은 꼴 경계가 핵심 칸을 잃지 않는다.
 * jsdom은 배치를 하지 않으므로 styles.css 규칙(미디어 조건이 맞는 것을 원문 차례로 덮음)으로 고정 높이 합을 센다 — 셈 꼴: .runtime/r325/progress.md 표.
 * 고친 것: 휴대폰 가로 덩이(손가락 기기·높이 500px 아래)에서 패널째 굴림·몸통 최소 96px — 아래 시트(폭 760 아래)의 몸통이 아래 띠와 함께 24~29px였다.
 * 앱을 띄우지 않는다(소스 글만 — 정리할 시계 0).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHEET_DEFAULT, VIEW_MIN_PX } from '../../src/app/layout';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
const CSS = read('src/app/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

// ───────────────────────── styles.css 규칙 읽기(textspacing241 꼴) ─────────────────────────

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
const RULES = readRules(CSS);

interface Form {
  name: string;
  w: number;
  h: number;
  coarse: boolean;
}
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
/** 그 꼴에서 선택자가 받는 선언(같은 속성은 원문 뒤가 이김) */
function decls(m: Form, sel: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of RULES) {
    if (!r.sels.includes(sel) || !r.media.every((q) => mediaMatch(q, m))) continue;
    for (const d of r.body.split(';')) {
      const c = d.indexOf(':');
      if (c > 0) out.set(d.slice(0, c).trim(), d.slice(c + 1).trim());
    }
  }
  return out;
}
const px = (v: string | undefined): number => (v && /^-?\d+(\.\d+)?px$/.test(v) ? parseFloat(v) : 0);
/** 높이: 못 박은 height와 최소 높이 가운데 큰 것 */
const tall = (d: Map<string, string>): number => Math.max(px(d.get('height')), px(d.get('min-height')));
const firstPx = (v: string | undefined): number => px((v ?? '').split(/\s+/)[0]);

// ───────────────────────── 화면 꼴 ─────────────────────────

const LANDSCAPE: Form[] = [
  { name: '휴대폰 가로 667×375(작은 휴대폰)', w: 667, h: 375, coarse: true },
  { name: '휴대폰 가로 740×360', w: 740, h: 360, coarse: true },
  { name: '휴대폰 가로 760×360(넓은 꼴 경계)', w: 760, h: 360, coarse: true },
  { name: '휴대폰 가로 844×390', w: 844, h: 390, coarse: true },
  { name: '휴대폰 가로 932×430', w: 932, h: 430, coarse: true },
];
const PORTRAIT: Form[] = [
  { name: '휴대폰 세로 360×740', w: 360, h: 740, coarse: true },
  { name: '휴대폰 세로 390×844', w: 390, h: 844, coarse: true },
  { name: '휴대폰 세로 430×932', w: 430, h: 932, coarse: true },
];
const TABLET: Form[] = [
  { name: '태블릿 세로 768×1024', w: 768, h: 1024, coarse: true },
  { name: '태블릿 가로 1024×768', w: 1024, h: 768, coarse: true },
];
const DESKTOP: Form[] = [
  { name: '넓은 화면(마우스 1280×800)', w: 1280, h: 800, coarse: false },
  { name: '좁은 마우스 창(600×800)', w: 600, h: 800, coarse: false },
];

/** 패널 몸통이 이만큼은 보여야(손가락 줄 44px 둘에 가까움 — NC 311차와 같은 값) */
const BODY_MIN = 96;
/** 휴대폰 가로 덩이(app.ts phoneQuery의 가로 갈래와 같은 조건) */
const LANDSCAPE_MQ = '(pointer: coarse) and (max-height: 499.98px)';

interface Size {
  form: string;
  narrow: boolean;
  stage: number;
  stageOpen: number;
  panel: number;
  head: number;
  body: number;
  bodyFoot: number;
  scrolls: boolean;
}
function size(m: Form): Size {
  const title = tall(decls(m, '.titlebar')) + 1;
  const tool = 2 * firstPx(decls(m, '.toolbar').get('padding')) + tall(decls(m, '.tbtn')) + 1;
  const status = tall(decls(m, '.statusbar')) + 1;
  const ws = m.h - title - tool - status;
  const narrow = m.w <= 759.98;
  const sheet = Number(/var\(--sheet-h,\s*([\d.]+)%\)/.exec(decls(m, '.panel').get('flex') ?? '')?.[1]) / 100;
  const panel = narrow ? ws * sheet : ws;
  const ph = decls(m, '.phead');
  const head = tall(decls(m, '.ptab')) + 1 + px(ph.get('padding-top'));
  const foot = (panel * Number(/^([\d.]+)%$/.exec(decls(m, '.pfoot').get('max-height') ?? '')?.[1])) / 100;
  const min = px(decls(m, '.pbody').get('min-height'));
  const ov = decls(m, '.panel').get('overflow-y') ?? decls(m, '.panel').get('overflow') ?? '';
  const scrolls = /^(auto|scroll)$/.test(ov);
  const r1 = (x: number): number => Math.round(x * 10) / 10;
  return {
    form: m.name,
    narrow,
    stage: r1(ws),
    stageOpen: r1(narrow ? ws - panel : ws),
    panel: r1(panel),
    head,
    body: r1(Math.max(panel - head, min)),
    bodyFoot: r1(Math.max(panel - head - foot, min)),
    scrolls,
  };
}

// ───────────────────────── 소스 글 ─────────────────────────

function srcFiles(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) srcFiles(p, out);
    else if (/\.(ts|css)$/.test(f)) out.push(p);
  }
  return out;
}

describe('325차: 1.3.4 화면 방향 — 잠금·방향 질의·휴대폰 가로와 태블릿 두 방향의 핵심 칸 높이', () => {
  it('(가)(나) 매니페스트 orientation 없음, 방향 잠금·방향 질의·방향 바뀜 듣기 0(src·index.html·public·사전)', () => {
    const bad: string[] = [];
    const manifest = JSON.parse(read('public/manifest.webmanifest')) as Record<string, unknown>;
    if ('orientation' in manifest) bad.push(`매니페스트 orientation: ${String(manifest.orientation)}`);
    const LOCK = /screen\.orientation|orientation\.lock|lockOrientation|orientationchange|\(\s*(?:orientation|(?:min-|max-)?aspect-ratio)\s*:/g;
    for (const f of [...srcFiles(join(ROOT, 'src')), join(ROOT, 'index.html')]) for (const m of readFileSync(f, 'utf8').matchAll(LOCK)) bad.push(`${f.slice(ROOT.length + 1)}: ${m[0]}`);
    for (const f of readdirSync(join(ROOT, 'public')).filter((x) => /\.(html|webmanifest|json|js)$/.test(x))) if (/orientation/.test(read(`public/${f}`))) bad.push(`public/${f}: orientation`);
    // 「기기를 돌리세요」 꼴 안내(원문은 사전 열쇠 — 열쇠만 본다)
    const ko = Object.keys(JSON.parse(read('site/locales/en.json')) as Record<string, string>);
    for (const k of ko) if (/(?:가로|세로)로 (?:돌|두)|돌려 (?:주|보)세요|화면을 돌리/.test(k)) bad.push(`사전 원문: ${k.slice(0, 60)}`);
    // 방향 질의: @media 머리 0, JS 미디어 질의(app.ts media()·matchMedia)도 폭·높이·손가락·테마·설치 꼴뿐
    for (const r of RULES) if (r.media.some((q) => /orientation|aspect-ratio/.test(q))) bad.push(`@media ${r.media.join(' · ')} { ${r.sels.join(', ')} }`);
    const app = read('src/app/app.ts');
    const queries = [...app.matchAll(/media\((`[^`]*`|'[^']*')\)/g)].map((m) => m[1]!);
    for (const q of queries) if (!/max-width|max-height|pointer|prefers-color-scheme|display-mode|NARROW_MQ/.test(q)) bad.push(`app.ts media(${q})`);
    expect.soft(queries.length, 'app.ts 미디어 질의를 찾음').toBeGreaterThanOrEqual(5);
    expect(bad, '어긴 것').toEqual([]);
  });

  it('(다) 휴대폰 가로 덩이: app.ts phoneQuery와 같은 조건, 패널째 굴림·몸통 최소 96px만 — 큰 칸을 숨기지 않는다', () => {
    expect(read('src/app/app.ts')).toContain(`phoneQuery = media(\`\${NARROW_MQ}, ${LANDSCAPE_MQ}\`)`);
    // 397차: 같은 덩이에 좁고 낮은 마우스 창을 더함(같은 아래 시트 — phoneQuery의 NARROW_MQ 갈래 · 높이 500 아래, shortsheet397)
    const block = RULES.filter((r) => r.media.length === 1 && r.media[0] === `${LANDSCAPE_MQ}, (max-width: 759.98px) and (max-height: 499.98px)`);
    expect(block.map((r) => `${r.sels.join(', ')} { ${r.body.trim().replace(/\s+/g, ' ')} }`), '휴대폰 가로 덩이').toEqual([
      '.panel { overflow-y: auto; }',
      `.pbody { min-height: ${BODY_MIN}px; }`,
    ]);
  });

  it('(다)(라) 크기 표: 휴대폰 가로 다섯·세로 셋·태블릿 두 방향에서 3D 보기 80px 이상, 패널 몸통 96px 이상(아래 띠가 있어도), 넓은 화면·세로는 지금 꼴 그대로', () => {
    // 셈이 앱 값과 같은 것을 쓰는지(아래 시트 기본 46% — 표 값은 0.1px로 반올림해 셋째 자리까지)
    expect(size(LANDSCAPE[1]!).panel / size(LANDSCAPE[1]!).stage).toBeCloseTo(SHEET_DEFAULT, 3);
    const bad: string[] = [];
    const rows = [...LANDSCAPE, ...PORTRAIT, ...TABLET].map(size);
    for (const s of rows) {
      if (s.stage < VIEW_MIN_PX || s.stageOpen < VIEW_MIN_PX) bad.push(`${s.form}: 3D 보기 ${s.stage}/패널 연 ${s.stageOpen}px(${VIEW_MIN_PX} 아래)`);
      if (s.bodyFoot < BODY_MIN) bad.push(`${s.form}: 패널 몸통 ${s.body}px·아래 띠와 ${s.bodyFoot}px(패널 ${s.panel} − 머리 ${s.head}, ${BODY_MIN} 아래)`);
      if (s.panel - s.head < BODY_MIN && !s.scrolls) bad.push(`${s.form}: 몸통 최소가 패널을 넘는데 패널이 굴리지 않음`);
    }
    // 손셈 고정(progress.md 표): 3D 보기 = 창 − 제목 막대 − 도구 막대 − 상태 막대, 좁은 꼴 패널 = 그 × 46%
    expect(rows.map((s) => [s.stage, s.stageOpen])).toEqual([
      [256, 138.2],
      [241, 130.1],
      [241, 241],
      [269, 269],
      [309, 309],
      [621, 335.3],
      [725, 391.5],
      [813, 439],
      [903, 903],
      [647, 647],
    ]);
    // 고치지 않은 꼴(넓은 화면·좁은 마우스 창·세로·태블릿)에는 새 규칙이 닿지 않는다(바)
    for (const m of [...DESKTOP, ...PORTRAIT, ...TABLET]) {
      if (decls(m, '.panel').has('overflow-y')) bad.push(`${m.name}: 패널 overflow-y가 바뀜`);
      if (px(decls(m, '.pbody').get('min-height')) !== 0) bad.push(`${m.name}: 몸통 min-height가 바뀜`);
    }
    expect(bad, '어긴 것').toEqual([]);
  });
});
