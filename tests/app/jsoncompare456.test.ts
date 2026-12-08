// 456차 가드 — 여러 값이 같은지를 통째 JSON 글로 견주지 않는다.
// DWG 545차: 여러 객체 특성 판정이 객체를 JSON.stringify로 통째 견줘, 키 차례·-0·부동소수 꼬리만 다른
// 같은 값을 다르게 셈. 이 앱 src/app의 첫 셈은 자리 하나 — 여는 덮개 제목(app.ts)이 새 제목을 다시 넣을지
// 볼 때 같은 짓기(mix·fileText)로 만든 섞은 글끼리 견준다(열쇠 차례가 같아 사용자에게 보이는 틀림 0 — 아래 넷째 시험).
// 그 자리 하나만 식 글자로 허용하고, 새 견줌이 들어오지 않게 굳힌다.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileText, mix } from '../../src/app/filetext';

const APP_DIR = join(process.cwd(), 'src', 'app');

/** 꼴 A — 두 JSON 글을 ===·!==·==·!=로 견줌(여러 줄에 걸친 꼴도). */
const PAIR = /JSON\.stringify\([^;]*?\)\s*[!=]==?\s*JSON\.stringify\(/g;

/** 알려진 자리 — 여는 덮개 제목(app.ts): 같은 mix 짓기로 만든 섞은 글끼리 견줌. 이 식이 바뀌면 이 가드도 함께 본다 */
const KNOWN = 'JSON.stringify(head) !== JSON.stringify(this.busyHead)';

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

/** 꼴 A와 꼴 B(한 줄에 `new Set(`과 `JSON.stringify(` — 글 모음 크기로 「모두 같음」 셈)가 걸린 줄 번호(1부터). */
function hitLines(text: string): number[] {
  const out: number[] = [];
  const lineOf = (index: number) => text.slice(0, index).split('\n').length;
  for (const m of text.matchAll(PAIR)) out.push(lineOf(m.index ?? 0));
  text.split('\n').forEach((line, i) => {
    if (line.includes('new Set(') && line.includes('JSON.stringify(')) out.push(i + 1);
  });
  return out;
}

describe('456차 — 같은 값 판정에 통째 JSON 견줌 없음', () => {
  const files = tsFiles(APP_DIR);

  it('src/app의 .ts 파일을 실제로 읽었다', () => {
    expect(files.length).toBeGreaterThan(10);
    expect(files).toContain('measure.ts');
    expect(files).toContain('app.ts');
  });

  it('거르개가 견줌 꼴을 잡고 홀로 쓴 JSON.stringify는 놓아 준다', () => {
    expect(hitLines('if (JSON.stringify(a) === JSON.stringify(b)) same();')).toEqual([1]);
    expect(hitLines('x\nconst one = new Set(xs.map((x) => JSON.stringify(x))).size === 1;')).toEqual([2]);
    expect(hitLines('localStorage.setItem(k, JSON.stringify(doc));')).toEqual([]);
  });

  it('src/app에서 두 JSON 글을 견주는 줄은 알려진 덮개 제목 하나뿐이다', () => {
    const known: string[] = [];
    const found: string[] = [];
    for (const f of files) {
      const text = readFileSync(join(APP_DIR, f), 'utf8');
      const lines = text.split('\n');
      for (const n of hitLines(text)) {
        const line = lines[n - 1] ?? '';
        (f === 'app.ts' && line.includes(KNOWN) ? known : found).push(`${f}:${n}`);
      }
    }
    expect(known).toHaveLength(1);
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
