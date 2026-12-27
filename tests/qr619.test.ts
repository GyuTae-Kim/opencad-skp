/** 619차: QR 만들기(src/app/qr.ts)와 이름표의 글(src/app/piecetag.ts), 늦게 누른 쪽으로 합치기(src/app/shopmarks.ts). 읽기는 규격의 자리와 차례로 여기서 따로 짰다(고치지는 않고, 정정 부호어가 맞는지만 본다) */
import { describe, expect, it } from 'vitest';
import { LEVELS, qrOf } from '../src/app/qr';
import { readTag, seekTag, type Tag, taggerOf, tagText } from '../src/app/piecetag';
import { cleared, did, type Mask, mergeExtras, mergeMarks, type Pieces, renamed, stamped } from '../src/app/shopmarks';

/** 규격의 표: 글 부호어와 블록의 수(L M Q H), 맞춤 무늬 */
const DATA = [[19, 16, 13, 9], [34, 28, 22, 16], [55, 44, 34, 26], [80, 64, 48, 36], [108, 86, 62, 46], [136, 108, 76, 60], [156, 124, 88, 66], [194, 154, 110, 86], [232, 182, 132, 100], [274, 216, 154, 122]];
const BLOCKS = [[1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 2, 2], [1, 2, 2, 4], [1, 2, 4, 4], [2, 4, 4, 4], [2, 4, 6, 5], [2, 4, 6, 6], [2, 5, 8, 8], [4, 5, 8, 8]];
const MIDS = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const twice = (a: number): number => ((a << 1) ^ (a & 128 ? 285 : 0)) & 255;
/** 글, 형식 정보의 다섯 비트와, 블록마다 나머지가 0인가 */
function read(cells: Uint8Array, n: number): { text: string; format: number; clean: boolean } {
  const v = (n - 17) / 4;
  const at = (r: number, c: number): number => cells[r * n + c]!;
  const format = ([0, 1, 2, 3, 4].reduce((s, c) => 2 * s + at(8, c), 0)) ^ 0b10101;
  const [level, mask] = [[1, 0, 3, 2][format >> 3]!, format & 7];
  const mids = MIDS[v - 1]!;
  const busy = (r: number, c: number): boolean => (r < 9 && (c < 9 || c > n - 9)) || (r > n - 9 && c < 9) || r === 6 || c === 6 || (v > 6 && ((r < 6 && c > n - 12) || (c < 6 && r > n - 12))) || mids.some((a) => mids.some((b) => !((a === 6 && b === 6) || (a === 6 && b === n - 7) || (a === n - 7 && b === 6)) && Math.abs(r - a) < 3 && Math.abs(c - b) < 3));
  const flip = (i: number, j: number): boolean => [(i + j) % 2, i % 2, j % 3, (i + j) % 3, (Math.floor(i / 2) + Math.floor(j / 3)) % 2, ((i * j) % 2) + ((i * j) % 3), (((i * j) % 2) + ((i * j) % 3)) % 2, (((i * j) % 3) + ((i + j) % 2)) % 2][mask] === 0;
  const bits: number[] = [];
  for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c = 5; for (let k = 0; k < n; k++) for (const x of [c, c - 1]) { const r = up ? n - 1 - k : k; if (!busy(r, x)) bits.push(at(r, x) ^ +flip(r, x)); } }
  const words = Array.from({ length: Math.floor(bits.length / 8) }, (_, k) => bits.slice(8 * k, 8 * k + 8).reduce((s, b) => 2 * s + b, 0));
  const [data, nb] = [DATA[v - 1]![level]!, BLOCKS[v - 1]![level]!];
  const [small, big, ecc] = [Math.floor(data / nb), data % nb, (words.length - data) / nb];
  const own = Array.from({ length: nb }, (): number[] => []);
  let p = 0;
  for (let i = 0; i <= small; i++) for (let b = 0; b < nb; b++) if (i < small || b >= nb - big) own[b]!.push(words[p++]!);
  for (let i = 0; i < ecc; i++) for (let b = 0; b < nb; b++) own[b]!.push(words[p++]!);
  // α의 거듭제곱마다 0인가: 거듭 곱하는 것은 두 배를 k번
  const clean = own.every((l) => Array.from({ length: ecc }, (_, k) => l.reduce((s, w) => { for (let q = 0; q < k; q++) s = twice(s); return s ^ w; }, 0)).every((s) => !s));
  const stream = own.flatMap((l) => l.slice(0, l.length - ecc)).flatMap((w) => Array.from({ length: 8 }, (_, k) => (w >> (7 - k)) & 1));
  let q = 0;
  const take = (k: number): number => { let s = 0; for (let i = 0; i < k; i++) s = 2 * s + stream[q++]!; return s; };
  const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  if (take(4) === 4) { const k = take(v < 10 ? 8 : 16); return { text: new TextDecoder().decode(Uint8Array.from({ length: k }, () => take(8))), format, clean }; }
  let text = '';
  let k = take(v < 10 ? 9 : 11);
  for (; k > 1; k -= 2) { const w = take(11); text += A[Math.floor(w / 45)]! + A[w % 45]!; }
  return { text: text + (k ? A[take(6)]! : ''), format, clean };
}
const MARK = { L: 1, M: 0, Q: 3, H: 2 };

describe('619차: QR 만들기', () => {
  it('크기 1 ~ 10과 수준 넷, 마스크 여덟에서 적은 글이 그대로 읽히고 정정 부호어의 나머지가 0이다', () => {
    const wrong: string[] = [];
    for (let v = 1; v <= 10; v++) LEVELS.forEach((level, k) => {
      const mask = (3 * v + k) % 8;
      const text = v % 2 ? 'OCS1/9F3A2C1B/12/3-4/2/A1B2C3D4'.slice(0, Math.floor((8 * DATA[v - 1]![k]! - 15) / 5.5)) : '옆판 가나다라マ문ä'.slice(0, Math.floor((DATA[v - 1]![k]! - 3) / 3));
      const q = qrOf(text, 'L', { version: v, level, mask })!;
      const got = read(q.cells, q.side);
      if (got.text !== text || got.format !== ((MARK[level] << 3) | mask) || !got.clean || q.side !== 17 + 4 * v) wrong.push(`${v}${level}${mask} ${got.text}`);
    });
    expect(wrong).toEqual([]);
    // 이름표의 글은 2번 크기에 들고, 남으면 수준을 올린다. 넘치면 만들지 않는다
    expect([qrOf('OCS1/9F3A2C1B/12/3-4/2/A1B2C3D4')!, qrOf('OCS1/9F')!].map((q) => `${q.version}${q.level}`)).toEqual(['2M', '1H']);
    expect(qrOf('가'.repeat(200))).toBeNull();
  });
});

/** 줄마다의 번호와 부품마다의 GUID의 길 */
const list = (rows: [no: number, paths: string[]][]): Pieces => ({ rows: rows.map(([no, l]) => ({ no, count: l.length })), id: (r, k) => ({ at: `${r}/${k}`, path: rows[r]![1][k]!, own: '' }), unit: () => 2 });
const [A, B] = ['aa000001', 'bb000002'];

describe('619차: 이름표에서 한 장으로', () => {
  it('같은 부품마다 글이 다르고, 읽으면 그 한 장이다. 고친 파일에서는 이어진 것과 달라진 것, 없어진 것을 가른다', () => {
    const now = list([[7, ['a1a1a1a1', 'a2a2a2a2', 'a3a3a3a3']], [9, ['b1b1b1b1']]]);
    const mine = taggerOf(A, () => now);
    const texts = [0, 1, 2].map((k) => tagText(mine.of(0, k)!));
    expect(texts).toEqual(['OCS1/AA000001/7/1-3/2/A1A1A1A1', 'OCS1/AA000001/7/2-3/2/A2A2A2A2', 'OCS1/AA000001/7/3-3/2/A3A3A3A3']);
    const seek = (text: string, key: string, l: Pieces): unknown => seekTag(readTag(text) as Tag, key.toUpperCase(), l);
    expect(texts.map((t) => seek(t, A, now))).toEqual([0, 1, 2].map((nth) => ({ row: 0, nth })));
    // 고친 파일: 하나가 빠져 몇째가 밀렸고, 하나는 크기가 달라져 다른 번호다
    const next = list([[7, ['a2a2a2a2']], [12, ['a3a3a3a3']]]);
    expect(texts.map((t) => seek(t, B, next))).toEqual([{ why: 'other' }, { row: 0, nth: 0, moved: true }, { row: 1, nth: 0, was: 7, moved: true }]);
    // 이 파일의 것인데 숨겨서 목록에 없다
    expect(seek(texts[0]!, A, next)).toEqual({ why: 'gone' });
  });
  it('GUID가 없으면 같은 파일에서는 번호와 몇째로, 다른 파일에서는 짐작이라고 한다. 다른 QR과 새 판의 것, 깨진 글은 받지 않는다', () => {
    const bare = list([[7, ['', '']]]);
    const text = tagText(taggerOf(A, () => bare).of(0, 1)!);
    expect([seekTag(readTag(text) as Tag, A.toUpperCase(), bare), seekTag(readTag(text) as Tag, B.toUpperCase(), bare), seekTag(readTag(text) as Tag, B.toUpperCase(), list([[7, ['', '', '']]]))]).toEqual([{ row: 0, nth: 1 }, { row: 0, nth: 1, guess: true }, { why: 'other' }]);
    expect(['https://a.test/7', 'OCS2/x', 'OCS1/AA000001/7/4-3/2/-', 'OCS1/AA000001/7/1-3/2', 'OCS1/AA000001/0/1-3/2/-'].map(readTag)).toEqual([null, 'new', null, null, null]);
  });
});

describe('619차: 두 기기의 표시 합치기', () => {
  const side = (of: [string, Mask][], when: [string, number[]][] = []) => ({ of: new Map(of), when: new Map(when) });
  it('단계마다 늦게 누른 쪽을 쓴다. 앞 단계를 뒤에 풀었으면 뒤 단계도 풀리고, 때를 모르는 표시는 가장 오래된 것이다. 어느 쪽에서 합쳐도 같다', () => {
    const a = side([['가', 1], ['나', 4], ['라', 1], ['마', 1]], [['가', [10]], ['나', [0, 0, 10]], ['다', [-30]], ['라', [40]]]);
    const b = side([['가', 2], ['다', 1], ['라', 1]], [['가', [0, 20]], ['나', [-15]], ['다', [20]], ['라', [40]], ['마', [-5]]]);
    const [x, y] = [mergeMarks(a, b), mergeMarks(b, a)];
    expect([[...x.of].sort(), x.more, x.less]).toEqual([[['가', 3], ['라', 1]], 1, [{ at: '나', mine: 4, theirs: 0, now: 0 }, { at: '마', mine: 1, theirs: 0, now: 0 }, { at: '다', mine: 0, theirs: 1, now: 0 }]]);
    expect([...y.of].sort()).toEqual([...x.of].sort());
    // 합친 것을 다시 합쳐도 같다
    expect(mergeMarks(x, b)).toMatchObject({ of: x.of, more: 0 });
  });
  it('더한 단계는 따로이고 하나라도 했으면 자른 것이다. 이름으로 잇는다. 그것만 풀면 저쪽에서 자른 것은 그대로다', () => {
    expect([did(8, 1), did(8, 2), did(8, 4), cleared(9, 4), cleared(15, 2), cleared(15, 1)]).toEqual([true, false, true, 1, 9, 0]);
    const got = mergeExtras([{ id: 4, name: '엣지' }], [{ id: 4, name: '포장' }, { id: 5, name: '엣지', edge: true }]);
    expect([got.extra.map((x) => `${x.id}${x.name}`), renamed(8 | 1, got.to), renamed(16, got.to)]).toEqual([['4엣지', '5포장'], 17, 8]);
    const [was, now] = [new Map([['가', 8]]), new Map([['가', 0]])];
    // 620차: 「잘랐음」을 푼 때는 뒤 단계에도 모두 적는다(lead620). 더한 단계만 풀었으면 그것에만
    const [one, all] = [stamped([], was, now, 50, () => A), stamped([], was, now, 50, () => A, 1)];
    expect([one, all.map((x) => [x.at, new Set(x.t), x.t.length > 4])]).toEqual([[{ at: '가', path: A, t: [0, 0, 0, -50] }], [['가', new Set([-50]), true]]]);
    expect(mergeMarks(side([], [['가', [0, 0, 0, -50]]]), side([['가', 1]], [['가', [40]]])).of.get('가')).toBe(1);
  });
});
