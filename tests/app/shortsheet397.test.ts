/**
 * 397차: 좁고 낮은 마우스 창의 아래 시트 몸통(README 남은 일 325차 줄 (2) — 「400% 확대 창(마우스 320×256)의 아래 시트 몸통도 같은 꼴로 작음,
 * 같은 덩이 조건에 낮은 창을 더하면 풀림」).
 * 325차는 휴대폰 가로(손가락 기기·높이 500px 아래)에만 패널째 굴림·몸통 최소 96px을 두었다. 마우스·트랙패드 창도 폭 760 아래면 같은 아래 시트
 * (3D 보기 자리의 46% — app.ts phoneQuery의 NARROW_MQ 갈래)인데, 높이까지 500 아래면(데스크톱 400% 확대 1280×1024 → 320×256, 화면 나눔·작은 창)
 * 그 덩이가 닿지 않아 아래 띠가 서면 패널 몸통이 몇 px~몇십 px였다(굴림도 없어 패널 줄을 볼 수 없음).
 * jsdom은 배치를 하지 않으므로 orientation325와 같은 styles.css 규칙 셈(미디어 조건이 맞는 것을 원문 차례로 덮음)으로 높이를 센다.
 * 앱을 띄우지 않는다(소스 글만 — 정리할 시계 0).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHEET_DEFAULT } from '../../src/app/layout';

const ROOT = resolve(__dirname, '../..');
const CSS = readFileSync(join(ROOT, 'src/app/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// ───────────────────────── styles.css 규칙 읽기(orientation325 꼴) ─────────────────────────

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
const tall = (d: Map<string, string>): number => Math.max(px(d.get('height')), px(d.get('min-height')));
const firstPx = (v: string | undefined): number => px((v ?? '').split(/\s+/)[0]);

/** 패널 몸통이 이만큼은 보여야(325차·NC 311차와 같은 값) */
const BODY_MIN = 96;

interface Size {
  form: string;
  stage: number;
  panel: number;
  head: number;
  body: number;
  bodyFoot: number;
  scrolls: boolean;
}
/** orientation325 size()와 같은 셈: 3D 보기 = 창 − 제목 막대 − 도구 막대 − 상태 막대, 아래 시트 = 그 × --sheet-h 기본, 몸통 = 시트 − 패널 머리(− 아래 띠) */
function size(m: Form): Size {
  const title = tall(decls(m, '.titlebar')) + 1;
  const tool = 2 * firstPx(decls(m, '.toolbar').get('padding')) + tall(decls(m, '.tbtn')) + 1;
  const status = tall(decls(m, '.statusbar')) + 1;
  const ws = m.h - title - tool - status;
  const sheet = Number(/var\(--sheet-h,\s*([\d.]+)%\)/.exec(decls(m, '.panel').get('flex') ?? '')?.[1]) / 100;
  const panel = ws * sheet;
  const head = tall(decls(m, '.ptab')) + 1 + px(decls(m, '.phead').get('padding-top'));
  const foot = (panel * Number(/^([\d.]+)%$/.exec(decls(m, '.pfoot').get('max-height') ?? '')?.[1])) / 100;
  const min = px(decls(m, '.pbody').get('min-height'));
  const ov = decls(m, '.panel').get('overflow-y') ?? decls(m, '.panel').get('overflow') ?? '';
  const r1 = (x: number): number => Math.round(x * 10) / 10;
  return {
    form: m.name,
    stage: r1(ws),
    panel: r1(panel),
    head,
    body: r1(Math.max(panel - head, min)),
    bodyFoot: r1(Math.max(panel - head - foot, min)),
    scrolls: /^(auto|scroll)$/.test(ov),
  };
}

// ───────────────────────── 화면 꼴 ─────────────────────────

/** 좁고 낮은 마우스 창(아래 시트 — 고칠 꼴): 데스크톱 확대(WCAG 1.4.10 기준 320×256 포함)·작은 창, 꼴 경계 */
const SHORT_NARROW_MOUSE: Form[] = [
  { name: '400% 확대 1280×1024 → 320×256', w: 320, h: 256, coarse: false },
  { name: '400% 확대 1920×1080 → 480×270', w: 480, h: 270, coarse: false },
  { name: '200% 확대 1280×720 → 640×360', w: 640, h: 360, coarse: false },
  { name: '작은 마우스 창 700×450', w: 700, h: 450, coarse: false },
  { name: '좁은·낮은 꼴 경계 759×499', w: 759, h: 499, coarse: false },
];
/** 바뀌지 않아야 할 꼴: 넓은 화면(옆 패널)·좁고 높은 마우스 창·넓고 낮은 마우스 창(옆 패널)·높이 경계 */
const UNCHANGED: Form[] = [
  { name: '넓은 화면(마우스 1280×800)', w: 1280, h: 800, coarse: false },
  { name: '좁은 마우스 창(600×800)', w: 600, h: 800, coarse: false },
  { name: '넓고 낮은 마우스 창(1280×450 — 옆 패널)', w: 1280, h: 450, coarse: false },
  { name: '넓은 꼴 경계 마우스 760×450(옆 패널)', w: 760, h: 450, coarse: false },
  { name: '높이 경계 마우스 700×500', w: 700, h: 500, coarse: false },
  { name: '휴대폰 세로 390×844', w: 390, h: 844, coarse: true },
  { name: '태블릿 가로 1024×768', w: 1024, h: 768, coarse: true },
];

const has = (m: Form): boolean => decls(m, '.panel').get('overflow-y') === 'auto' && px(decls(m, '.pbody').get('min-height')) === BODY_MIN;

describe('397차: 좁고 낮은 마우스 창의 아래 시트도 패널째 굴림·몸통 최소 96px(325차 줄 (2))', () => {
  it('셈이 앱 값을 쓴다(아래 시트 기본 46%)', () => {
    const s = size(SHORT_NARROW_MOUSE[0]!);
    expect(s.panel / s.stage).toBeCloseTo(SHEET_DEFAULT, 2);
  });

  it('좁고 낮은 마우스 창: 아래 띠가 서도 몸통 96px 이상, 몸통 최소가 시트를 넘으면 패널이 굴린다', () => {
    const bad: string[] = [];
    for (const s of SHORT_NARROW_MOUSE.map(size)) {
      if (s.bodyFoot < BODY_MIN) bad.push(`${s.form}: 패널 몸통 ${s.body}px·아래 띠와 ${s.bodyFoot}px(시트 ${s.panel} − 머리 ${s.head}, ${BODY_MIN} 아래)`);
      if (s.panel - s.head < BODY_MIN && !s.scrolls) bad.push(`${s.form}: 몸통 최소가 시트를 넘는데 패널이 굴리지 않음`);
    }
    expect(bad, '어긴 것').toEqual([]);
  });

  it('덩이가 닿는 꼴 = 아래 시트(좁음 또는 손가락 가로) 이면서 높이 500 아래 — 격자 전수(넓은 화면·세로·태블릿·옆 패널은 그대로)', () => {
    const bad: string[] = [];
    for (const coarse of [false, true])
      for (let w = 280; w <= 1440; w += 40)
        for (let h = 200; h <= 1100; h += 30) {
          const m = { name: `${coarse ? '손가락' : '마우스'} ${w}×${h}`, w, h, coarse };
          const want = h <= 499.98 && (w <= 759.98 || coarse);
          if (has(m) !== want) bad.push(`${m.name}: 덩이 ${has(m) ? '닿음' : '안 닿음'}(바란 것 ${want ? '닿음' : '안 닿음'})`);
        }
    // 경계 둘레(759/760·499/500)
    for (const [w, h] of [[759, 499], [760, 499], [759, 500], [760, 500]] as const) {
      const m = { name: `마우스 ${w}×${h}`, w, h, coarse: false };
      if (has(m) !== (w <= 759.98 && h <= 499.98)) bad.push(`${m.name}: 경계 판정이 다름`);
    }
    for (const m of UNCHANGED) if (has(m)) bad.push(`${m.name}: 바뀌지 않아야 할 꼴에 덩이가 닿음`);
    expect(bad, '어긴 것').toEqual([]);
  });
});
