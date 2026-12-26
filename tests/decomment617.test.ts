/** 617차: 소스를 글로 훑는 시험이 함께 쓰는 주석 지우기(tests/decomment.ts) — 글 안의 별표와 빗금을 주석으로 보지 않고, 줄 수를 지킨다 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decomment } from './decomment';

describe('617차: 주석 지우기', () => {
  it('따옴표 · 틀 글 · 정규식 속의 별표와 빗금은 두고 주석만 지운다', () => {
    const bad = ([
      ["pick('image/*'); a(); /* 말 */ b();", "pick('image/*'); a();  b();"],
      ["const u = 'a//b'; // 두 빗금", "const u = 'a//b'; "],
      ['`${x /* 식 */}//글 ${`/*${y}*/`}` + 1 // 끝', '`${x }//글 ${`/*${y}*/`}` + 1 '],
      ['s.replace(/[/*]"/g, 1) /* a\nb */ / 2', 's.replace(/[/*]"/g, 1) \n / 2'],
      ['return /\\/\\//.test(s) || a / b / c; // d', 'return /\\/\\//.test(s) || a / b / c; '],
      ['({ a: 1 }) // c\n/x*/.test(q)', '({ a: 1 }) \n/x*/.test(q)'],
    ] as const).filter(([s, want]) => decomment(s) !== want).map(([s]) => `${s} → ${decomment(s)}`);
    expect(bad).toEqual([]);
  });
  it('src/app의 모든 파일에서 줄 수가 그대로이고 줄 첫머리에 주석이 남지 않는다', () => {
    const dir = resolve(__dirname, '../src/app');
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
    const bad = files.filter((f) => { const s = readFileSync(join(dir, f), 'utf8'); const got = decomment(s); return got.split('\n').length !== s.split('\n').length || /^\s*(?:\/\/|\/\*)/m.test(got); });
    expect([files.length > 100, bad]).toEqual([true, []]);
    // 전에는 이 파일의 파일 고르기 뒤 두 줄을 건너뛰었다
    expect(decomment(readFileSync(join(dir, 'quoteview.ts'), 'utf8'))).toContain("this.button('logo-off'");
  });
});
