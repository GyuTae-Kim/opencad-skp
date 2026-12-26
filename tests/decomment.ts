/**
 * 617차: 소스를 글로 훑는 시험이 함께 쓰는 주석 지우기. 줄 수는 그대로 둔다(걸린 자리의 줄 번호가 맞게).
 * 전에는 시험마다 정규식으로 지워, 글 안의 것(파일 고르기의 image/ 뒤 별표, 주소의 두 빗금)을 주석의 처음으로 보고 다음 주석이 끝나는 데까지의 코드를 말없이 건너뛰었다.
 *
 * - 따옴표의 글, 틀 글(끼운 식의 속은 코드), 정규식의 속은 그대로 둔다
 * - 빗금이 나누기인지 정규식인지는 바로 앞의 글자로 가른다: 값이 끝난 뒤(이름 · 수 · 닫는 괄호 · 글)면 나누기다. return 같은 낱말 뒤는 정규식이다
 */
const VALUE = /[\w$)\]"'`]$/;
const WORDS = /(?:^|[^\w$.])(?:return|typeof|case|in|of|new|delete|void|do|else|yield|await|throw|instanceof)$/;
const REGEX = /\/(?:[^\\/[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/\w*/y;
const kept = new Map<string, string>();
export function decomment(s: string): string {
  const had = kept.get(s);
  if (had !== undefined) return had;
  const out: string[] = [];
  /** 끼운 식마다 열린 중괄호의 수 */
  const deep: number[] = [];
  const spot = /[/'"`{}]/g;
  let from = 0;
  /** 바로 앞의 주석이 시작한 데와 끝난 데 */
  let [head, tail] = [-1, -1];
  const drop = (at: number, end: number): number => { out.push(s.slice(from, at), s.slice(at, end).replace(/[^\n]/g, '')); if (tail < 0 || s.slice(tail, at).trim()) head = at; from = tail = end; return end; };
  /** 틀 글의 속: 끝이나 끼운 식의 앞까지 */
  const words = (i: number): number => { for (; i < s.length; i++) { if (s[i] === '\\') i++; else if (s[i] === '`') return i + 1; else if (s[i] === '$' && s[i + 1] === '{') { deep.push(0); return i + 2; } } return i; };
  for (let m = spot.exec(s); m; m = spot.exec(s)) {
    const [i, c] = [m.index, m[0]];
    let next = i + 1;
    if (c === '/' && s[next] === '*') { const end = s.indexOf('*/', i + 2); next = drop(i, end < 0 ? s.length : end + 2); }
    else if (c === '/' && s[next] === '/') { const end = s.indexOf('\n', i); next = drop(i, end < 0 ? s.length : end); }
    else if (c === '/') {
      const to = tail >= 0 && !s.slice(tail, i).trim() ? head : i;
      const before = s.slice(Math.max(0, to - 60), to).trimEnd();
      REGEX.lastIndex = i;
      if ((!VALUE.test(before) || WORDS.test(before)) && REGEX.test(s)) next = REGEX.lastIndex;
    } else if (c === '`') next = words(next);
    else if (c === '{') { if (deep.length) deep[deep.length - 1]!++; }
    else if (c === '}') { if (deep.length && !deep[deep.length - 1]!--) { deep.pop(); next = words(next); } }
    else { while (next < s.length && s[next] !== c && s[next] !== '\n') next += s[next] === '\\' ? 2 : 1; next++; }
    spot.lastIndex = next;
  }
  out.push(s.slice(from));
  const text = out.join('');
  kept.set(s, text);
  return text;
}
