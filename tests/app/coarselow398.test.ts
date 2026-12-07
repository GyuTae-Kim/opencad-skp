/**
 * 398차: 「손가락 기기 · 높이 500px 아래」 갈래만 둔 화면 덩이 가드(397차 「다른 앱 후보」 꼴을 SKP 안 모든 덩이로 셈 — 어김 0, 재발 막기).
 * 325차는 휴대폰 가로(손가락 기기 · 높이 500px 아래)에만 아래 시트의 패널째 굴림 · 몸통 최소 96px을 두어, 같은 아래 시트를 쓰는
 * 좁고 낮은 마우스 창(데스크톱 400% 확대 1280×1024 → 320×256 · 작은 창)은 몸통이 20.8px이었다(397차가 고침 — shortsheet397).
 * 398차 셈: styles.css에서 `(pointer: coarse) and (max-height: …)` 갈래를 품은 덩이는 넷(알림 자리 · 휴대폰 도구 막대 · 손가락 모두 고르기 ·
 * 아래 시트 몸통)이고, 손가락 입력 기능(모두 고르기 — 마우스 · 키보드는 Ctrl+A) 하나를 빼면 모두 좁고 낮은 마우스 창에도 닿는다.
 * app.ts의 같은 꼴 질의(phoneQuery — 뷰 큐브 크기 · 패널 처음 닫힘)도 NARROW_MQ 갈래로 닿는다.
 * 새 덩이가 손가락 갈래만 두면(325차 꼴) 이 가드가 잡는다. jsdom은 배치를 하지 않으므로 미디어 조건 셈만(shortsheet397 꼴), 앱을 띄우지 않는다(정리할 시계 0).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '');
const CSS = strip(readFileSync(join(ROOT, 'src/app/styles.css'), 'utf8'));
const APP = readFileSync(join(ROOT, 'src/app/app.ts'), 'utf8');

// ───────────────────────── styles.css 덩이 읽기(shortsheet397 꼴) ─────────────────────────

interface Rule {
  sels: string[];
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
    if (head.startsWith('@media')) readRules(inner, [...media, head.slice(6).trim().replace(/\s+/g, ' ')], out);
    else if (!head.startsWith('@')) out.push({ sels: head.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), media });
    i = j;
  }
}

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

/** 손가락 기기 · 낮은 창 갈래: `(pointer: coarse) and (max-height: …)` */
const COARSE_LOW = /\(\s*pointer\s*:\s*coarse\s*\)\s+and\s+\(\s*max-height\s*:/;

/** 좁고 낮은 마우스 창(아래 시트 — 휴대폰 가로와 같은 자리 사정): 데스크톱 확대(WCAG 1.4.10 기준 320×256 포함) · 작은 창 · 꼴 경계 */
const SHORT_NARROW_MOUSE: Form[] = [
  { name: '400% 확대 1280×1024 → 320×256', w: 320, h: 256, coarse: false },
  { name: '400% 확대 1920×1080 → 480×270', w: 480, h: 270, coarse: false },
  { name: '200% 확대 1280×720 → 640×360', w: 640, h: 360, coarse: false },
  { name: '작은 마우스 창 700×450', w: 700, h: 450, coarse: false },
  { name: '좁은·낮은 꼴 경계 759×499', w: 759, h: 499, coarse: false },
];
/** 휴대폰 가로(그 갈래가 닿아야 할 손가락 꼴 — 셈이 갈래를 읽는지 확인) */
const PHONE_LANDSCAPE: Form = { name: '휴대폰 가로 844×390', w: 844, h: 390, coarse: true };

/**
 * 손가락 입력 기능이라 마우스 창에 없어야 맞는 선택자(까닭과 함께 — 새로 더할 때도 까닭을 적는다).
 * 공간(몸통 · 굴림 · 자리) 규칙은 여기에 넣지 않는다.
 */
const TOUCH_INPUT_ONLY: Record<string, string> = {
  '.toolbar .tb-selall': '32차 — 손가락 기기의 안내 모두 고르기(키보드 Ctrl+A · ⌘A 대신, 마우스 · 키보드 창은 단축키)',
};

interface Block {
  query: string;
  sels: string[];
}
/** 손가락 · 낮은 창 갈래를 품은 @media 덩이(질의마다 선택자 모음) */
function coarseLowBlocks(css: string): Block[] {
  const by = new Map<string, string[]>();
  for (const r of readRules(css)) {
    const q = r.media.find((m) => COARSE_LOW.test(m));
    if (q === undefined) continue;
    const list = by.get(q) ?? [];
    list.push(...r.sels);
    by.set(q, list);
  }
  return [...by].map(([query, sels]) => ({ query, sels }));
}
/** 가드: 손가락 입력 기능만 든 덩이가 아니면 좁고 낮은 마우스 창 모두에 닿아야 한다 */
function violations(blocks: Block[]): string[] {
  const bad: string[] = [];
  for (const b of blocks) {
    if (b.sels.every((s) => s in TOUCH_INPUT_ONLY)) continue;
    for (const m of SHORT_NARROW_MOUSE)
      if (!mediaMatch(b.query, m)) bad.push(`@media ${b.query} { ${b.sels.join(', ')} }: ${m.name}에 닿지 않음(손가락 갈래만)`);
  }
  return bad;
}

const BLOCKS = coarseLowBlocks(CSS);

describe('398차: 손가락 · 낮은 창 갈래만 둔 덩이 가드(좁고 낮은 마우스 창도 같은 자리 사정)', () => {
  it('셈이 덩이를 읽는다 — 손가락 · 낮은 창 갈래 덩이가 있고, 모두 휴대폰 가로에 닿는다', () => {
    // 질의 글로 모음 — 알림 자리 · 휴대폰 도구 막대는 같은 질의(app.ts phoneQuery)라 하나, 모두 고르기 · 아래 시트 몸통이 하나씩
    expect(BLOCKS.length, '읽은 질의 수').toBeGreaterThanOrEqual(3);
    for (const b of BLOCKS) expect(mediaMatch(b.query, PHONE_LANDSCAPE), b.query).toBe(true);
    // 325차 · 397차 아래 시트 덩이가 셈 안에 있다
    expect(BLOCKS.some((b) => b.sels.includes('.pbody')), '아래 시트 몸통 덩이').toBe(true);
  });

  it('손가락 입력 기능 덩이를 빼면 모두 좁고 낮은 마우스 창에도 닿는다', () => {
    expect(violations(BLOCKS), '어긴 덩이').toEqual([]);
  });

  it('손가락 입력 기능 목록은 실제로 손가락 · 낮은 창 덩이에 있는 선택자만(낡은 뺌 0)', () => {
    const seen = new Set(BLOCKS.flatMap((b) => b.sels));
    expect(Object.keys(TOUCH_INPUT_ONLY).filter((s) => !seen.has(s)), '덩이에 없는 뺌').toEqual([]);
  });

  it('자기 확인: 397차 전 아래 시트 덩이(손가락 갈래만)는 가드가 잡는다', () => {
    const before = strip('@media (pointer: coarse) and (max-height: 499.98px) { .panel { overflow-y: auto; } .pbody { min-height: 96px; } }');
    const bad = violations(coarseLowBlocks(before));
    expect(bad.length).toBe(SHORT_NARROW_MOUSE.length);
    expect(bad[0]).toContain('320×256');
  });

  it('app.ts의 같은 꼴 질의(phoneQuery 등)도 좁고 낮은 마우스 창에 닿는다(NARROW_MQ 갈래)', () => {
    const narrow = /const NARROW_MQ = `\(max-width: \$\{NARROW_WIDTH - 0\.02\}px\)`/.test(APP);
    const width = Number(/const NARROW_WIDTH = (\d+)/.exec(APP)?.[1]);
    expect(narrow && width > 0, 'NARROW_MQ 꼴').toBe(true);
    const queries = [...APP.matchAll(/media\(`([^`]*)`\)/g)].map((q) => q[1]!.replace('${NARROW_MQ}', `(max-width: ${width - 0.02}px)`)).filter((q) => COARSE_LOW.test(q));
    expect(queries.length, 'app.ts 손가락 · 낮은 창 질의').toBeGreaterThanOrEqual(1);
    const bad = queries.flatMap((q) => SHORT_NARROW_MOUSE.filter((m) => !mediaMatch(q, m)).map((m) => `${q}: ${m.name}`));
    expect(bad, '어긴 질의').toEqual([]);
  });
});
