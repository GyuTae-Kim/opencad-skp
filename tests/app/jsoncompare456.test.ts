// 456차 가드 — 여러 값이 같은지를 통째 JSON 글로 견주지 않는다.
// DWG 545차: 여러 객체 특성 판정이 객체를 JSON.stringify로 통째 견줘, 키 차례·-0·부동소수 꼬리만 다른
// 같은 값을 다르게 셈. 이 앱 src/app의 첫 셈은 자리 하나 — 여는 덮개 제목(app.ts)이 새 제목을 다시 넣을지
// 볼 때 같은 짓기(mix·fileText)로 만든 섞은 글끼리 견준다(열쇠 차례가 같아 사용자에게 보이는 틀림 0 — 아래 넷째 시험).
// 462차: 거르개가 한 줄에 `JSON.stringify(…) === JSON.stringify(` 꼴만 세어, `=> JSON.stringify(`로 지은 열쇠 함수를
// 두 번 불러 견주는 꼴(infotab.ts 장면 규칙 안내 `key(p.axes) !== key(d.axes)` — 73차부터)을 놓쳤다(461차가 찾음).
// 꼴 C로 넓히고, 그 자리는 문서·장면 축이 같은 짓기(vffroot.ts axesValue → pages.ts readAxes 한 꼴)라 열쇠 차례·없는 칸이
// 같아 허용한다(실제 앱 셈 — tests/app/sceneaxes462.test.ts). 알려진 자리만 식 글자로 허용하고, 새 견줌이 들어오지 않게 굳힌다.
// 472차: 사용자 결정(12-10)으로 그 자리는 칸의 수마다 상대 허용 오차 1e-9로 견주게 고쳐(1e-15 꼴 수 찌꺼기 = 같은 축) 허용 목록에서 뺐다.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileText, mix } from '../../src/app/filetext';

const APP_DIR = join(process.cwd(), 'src', 'app');

/** 꼴 A — 두 JSON 글을 ===·!==·==·!=로 견줌(여러 줄에 걸친 꼴도). */
const PAIR = /JSON\.stringify\([^;]*?\)\s*[!=]==?\s*JSON\.stringify\(/g;

/**
 * 꼴 C(462차) — `=> JSON.stringify(`로 지은 열쇠 함수(형 표시·여러 줄 꼴도), 또는 `return JSON.stringify(`만 하는 function의 이름.
 * 그 이름을 두 번 불러 견주면(`key(a) !== key(b)`) 꼴 A와 같다.
 */
const KEY_FN = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*[^;\n]*?=>\s*JSON\.stringify\(|function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)[^{]*\{\s*return\s+JSON\.stringify\(/g;

/** 알려진 자리(파일, 식 글자, 까닭) — 이 식이 바뀌면 이 가드도 함께 본다 */
const KNOWN: [string, string, string][] = [
  ['app.ts', 'JSON.stringify(head) !== JSON.stringify(this.busyHead)', '여는 덮개 제목 — 같은 mix 짓기로 만든 섞은 글끼리 견줌(456차)'],
  // 472차: infotab.ts 장면 규칙 안내(`key(p.axes) !== key(d.axes)`)는 칸의 수마다 허용 오차로 견주게 고쳐 이 목록에서 뺐다(sceneaxes472)
];

/** src/app 아래 .ts 파일(하위 폴더 포함)을 뿌리 기준 이름으로. */
function tsFiles(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...tsFiles(join(dir, e.name), rel));
    else if (e.name.endsWith('.ts')) out.push(rel);
  }
  return out.sort();
}

/** 꼴 A, 꼴 B(한 줄에 `new Set(`과 `JSON.stringify(` — 글 모음 크기로 「모두 같음」 셈), 꼴 C가 걸린 줄 번호(1부터, 차례대로 한 번씩). */
function hitLines(text: string): number[] {
  const out: number[] = [];
  const lineOf = (index: number) => text.slice(0, index).split('\n').length;
  for (const m of text.matchAll(PAIR)) out.push(lineOf(m.index ?? 0));
  for (const m of text.matchAll(KEY_FN)) {
    const name = (m[1] ?? m[2] ?? '').replace(/\$/g, '\\$');
    const call = new RegExp(`(?<![\\w$.])${name}\\([^;]*?\\)\\s*[!=]==?\\s*${name}\\(`, 'g');
    for (const c of text.matchAll(call)) out.push(lineOf(c.index ?? 0));
  }
  text.split('\n').forEach((line, i) => {
    if (line.includes('new Set(') && line.includes('JSON.stringify(')) out.push(i + 1);
  });
  return [...new Set(out)].sort((x, y) => x - y);
}

describe('456차 — 같은 값 판정에 통째 JSON 견줌 없음', () => {
  const files = tsFiles(APP_DIR);

  it('src/app의 .ts 파일을 실제로 읽었다', () => {
    expect(files.length).toBeGreaterThan(10);
    expect(files).toContain('measure.ts');
    expect(files).toContain('app.ts');
    expect(files).toContain('infotab.ts');
  });

  it('거르개가 견줌 꼴을 잡고 홀로 쓴 JSON.stringify는 놓아 준다', () => {
    expect(hitLines('if (JSON.stringify(a) === JSON.stringify(b)) same();')).toEqual([1]);
    expect(hitLines('x\nconst one = new Set(xs.map((x) => JSON.stringify(x))).size === 1;')).toEqual([2]);
    expect(hitLines('localStorage.setItem(k, JSON.stringify(doc));')).toEqual([]);
  });

  it('462차 꼴 C: 열쇠 함수를 두 번 불러 견주는 꼴(형 표시·여러 줄·function)을 잡고, 견주지 않는 열쇠 쓰임은 놓아 준다', () => {
    expect(hitLines('const key = (a: T | null | undefined): string => JSON.stringify(a ?? null);\nconst diff = xs.some((p) => key(p.axes) !== key(d.axes));')).toEqual([2]);
    expect(hitLines('const k = (v: unknown) =>\n  JSON.stringify(v);\nif (k(a) ===\n  k(b)) same();')).toEqual([3]);
    expect(hitLines('function key(a) {\n  return JSON.stringify(a);\n}\nif (key(x) != key(y)) go();')).toEqual([4]);
    expect(hitLines('const key = (a) => JSON.stringify(a);\nseen.set(key(a), 1);\nif (seen.has(key(b))) dup();')).toEqual([]);
    // 다른 이름끼리·이름이 꼬리로만 같은 함수는 꼴 C가 아니다
    expect(hitLines('const key = (a) => JSON.stringify(a);\nif (key(a) !== other(b)) x();\nif (mykey(a) !== mykey(b)) y();')).toEqual([]);
  });

  it('src/app에서 두 JSON 글을 견주는 줄은 알려진 한 자리(덮개 제목)뿐이다(472차 — 장면 규칙 안내는 수로 견줌)', () => {
    const known: string[] = [];
    const found: string[] = [];
    for (const f of files) {
      const text = readFileSync(join(APP_DIR, f), 'utf8');
      const lines = text.split('\n');
      for (const n of hitLines(text)) {
        const line = lines[n - 1] ?? '';
        (KNOWN.some(([file, expr]) => f === file && line.includes(expr)) ? known : found).push(`${f}:${n}`);
      }
    }
    expect(known.map((k) => k.split(':')[0]), `알려진 자리 ${known.join(', ')}`).toEqual(KNOWN.map(([file]) => file));
    expect(found).toEqual([]);
  });

  it('알려진 자리: 같은 짓기로 만든 덮개 제목은 이름이 같으면 같은 글, 다르면 다른 글', () => {
    const head = (name: string) => mix`${fileText(name)} 여는 중…`;
    expect(head('a.skp')).toEqual([{ file: 'a.skp' }, ' 여는 중…']);
    expect(JSON.stringify(head('a.skp'))).toBe(JSON.stringify(head('a.skp')));
    expect(JSON.stringify(head('a.skp'))).not.toBe(JSON.stringify(head('b.skp')));
    // 끝 빈칸·대소문자만 다른 이름도 다른 제목(덮개가 떠 있는 동안 뒤 열기가 앞 열기를 밀어낸 꼴)
    expect(JSON.stringify(head('a.skp'))).not.toBe(JSON.stringify(head('a.skp ')));
    expect(JSON.stringify(head('a.skp'))).not.toBe(JSON.stringify(head('A.skp')));
  });
});
