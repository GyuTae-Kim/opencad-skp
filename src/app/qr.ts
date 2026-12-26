/**
 * 619차: QR 코드를 만드는 셈(순수 셈, DOM 없음) — 글 하나를 검고 흰 칸으로 바꾼다. 이름표(labelview.ts)가 부품 한 장마다 하나씩 쓴다. 공개된 규격(ISO/IEC 18004)의 설명에서 스스로 짰고 다른 라이브러리의 코드를 쓰지 않는다.
 *
 * - 크기는 1 ~ 10번(한 변 21 ~ 57칸)까지다. 이름표의 글은 30자쯤이라 2번이면 든다. 드는 가장 작은 크기를 고르고, 그 크기에 들면 오류 정정 수준을 한 단계씩 올린다
 * - 글은 숫자와 영어 대문자, 몇 가지 부호뿐이면 두 글자에 11비트로, 아니면 UTF-8 바이트로 적는다
 * - 마스크 여덟 가지를 모두 대어 보고 규격의 벌점이 가장 적은 것을 고른다
 * - 읽는 것은 브라우저의 BarcodeDetector다(scan.ts)
 * - 일의 양: 한 변의 칸 수의 제곱 × 마스크 여덟
 */
export type Level = 'L' | 'M' | 'Q' | 'H';
export const LEVELS: readonly Level[] = ['L', 'M', 'Q', 'H'];
/** 형식 정보에 적는 두 비트 */
const MARK: Readonly<Record<Level, number>> = { L: 1, M: 0, Q: 3, H: 2 };
/** 크기마다 모든 부호어의 수와, 수준마다 [블록마다의 정정 부호어, 블록의 수] */
const SIZES: readonly (readonly [all: number, ...ecc: (readonly [number, number])[]])[] = [
  [26, [7, 1], [10, 1], [13, 1], [17, 1]], [44, [10, 1], [16, 1], [22, 1], [28, 1]], [70, [15, 1], [26, 1], [18, 2], [22, 2]], [100, [20, 1], [18, 2], [26, 2], [16, 4]], [134, [26, 1], [24, 2], [18, 4], [22, 4]],
  [172, [18, 2], [16, 4], [24, 4], [28, 4]], [196, [20, 2], [18, 4], [18, 6], [26, 5]], [242, [24, 2], [22, 4], [22, 6], [26, 6]], [292, [30, 2], [22, 5], [20, 8], [24, 8]], [346, [18, 4], [26, 5], [24, 8], [28, 8]],
];
const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
/** 짧은 글의 갈래인가 */
const plain = (s: string): boolean => [...s].every((c) => CHARS.includes(c));
export const sideOf = (version: number): number => 17 + 4 * version;
const eccOf = (version: number, level: Level): readonly [number, number] => SIZES[version - 1]![1 + LEVELS.indexOf(level)] as readonly [number, number];
/** 글을 담을 수 있는 비트 */
const roomOf = (version: number, level: Level): number => { const [ecc, n] = eccOf(version, level); return 8 * (SIZES[version - 1]![0] - ecc * n); };
const bitsOf = (s: string, version: number): number => (plain(s) ? 4 + (version < 10 ? 9 : 11) + 11 * Math.floor(s.length / 2) + 6 * (s.length % 2) : 4 + (version < 10 ? 8 : 16) + 8 * new TextEncoder().encode(s).length);

// ───────────────────────── 나머지를 셈하는 체(256) ─────────────────────────

const [EXP, LOG] = [new Uint8Array(512), new Uint8Array(256)];
for (let k = 0, v = 1; k < 255; k++) {
  [EXP[k], EXP[k + 255], LOG[v]] = [v, v, k];
  v = v & 128 ? (v << 1) ^ 0x11d : v << 1;
}
const times = (a: number, b: number): number => (a && b ? EXP[LOG[a]! + LOG[b]!]! : 0);
/** 정정 부호어: 글을 (x − α⁰)(x − α¹)…로 나눈 나머지 */
function restOf(data: readonly number[], n: number): number[] {
  let gen = [1];
  for (let k = 0; k < n; k++) gen = Array.from({ length: gen.length + 1 }, (_, i) => (gen[i] ?? 0) ^ times(gen[i - 1] ?? 0, EXP[k]!));
  const rest = [...data, ...gen.slice(1).map(() => 0)];
  data.forEach((_, i) => { const lead = rest[i]!; if (lead) gen.forEach((g, k) => { rest[i + k]! ^= times(g, lead); }); });
  return rest.slice(data.length);
}

/** 글 → 부호어들(블록을 섞은 차례) */
function wordsOf(s: string, version: number, level: Level): number[] {
  const bits: number[] = [];
  const put = (v: number, n: number): void => { for (let k = n - 1; k >= 0; k--) bits.push((v >> k) & 1); };
  if (plain(s)) {
    put(2, 4);
    put(s.length, version < 10 ? 9 : 11);
    for (let k = 0; k < s.length; k += 2) { const [a, b] = [CHARS.indexOf(s[k]!), s[k + 1]]; if (b === undefined) put(a, 6); else put(45 * a + CHARS.indexOf(b), 11); }
  } else {
    const bytes = new TextEncoder().encode(s);
    put(4, 4);
    put(bytes.length, version < 10 ? 8 : 16);
    for (const v of bytes) put(v, 8);
  }
  const room = roomOf(version, level);
  put(0, Math.min(4, room - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = Array.from({ length: bits.length / 8 }, (_, k) => bits.slice(8 * k, 8 * k + 8).reduce((v, b) => 2 * v + b, 0));
  for (let k = 0; data.length < room / 8; k++) data.push(k % 2 ? 0x11 : 0xec);
  // 블록: 뒤의 블록들이 하나씩 길다
  const [ecc, n] = eccOf(version, level);
  const short = Math.floor(data.length / n);
  const long = data.length % n;
  let at = 0;
  const blocks = Array.from({ length: n }, (_, k) => { const l = data.slice(at, (at += short + +(k >= n - long))); return { l, rest: restOf(l, ecc) }; });
  const mix = (of: (b: (typeof blocks)[number]) => readonly number[]): number[] => Array.from({ length: short + 1 + ecc }, (_, i) => blocks.flatMap((b) => of(b)[i] ?? [])).flat();
  return [...mix((b) => b.l), ...mix((b) => b.rest)];
}

const MASKS: readonly ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];
/** 앞의 것을 나눈 나머지를 뒤에 붙인다(형식과 크기의 정보) */
const checked = (v: number, gen: number, n: number): number => { let rest = v << n; const top = Math.floor(Math.log2(gen)); for (let k = 31 - Math.clz32(rest); rest && k >= top; k = 31 - Math.clz32(rest)) rest ^= gen << (k - top); return (v << n) | rest; };
/** 맞춤 무늬의 가운데들 */
const centres = (version: number): number[] => (version < 2 ? [] : version < 7 ? [6, sideOf(version) - 7] : [6, (sideOf(version) - 1) / 2, sideOf(version) - 7]);

export interface Qr {
  /** 한 변의 칸 */
  side: number;
  level: Level;
  version: number;
  mask: number;
  /** 줄마다 왼쪽부터: 1이 검정 */
  cells: Uint8Array;
}
/** 그 글이 드는 가장 작은 크기. 너무 길면 0 */
export const versionFor = (s: string, least: Level = 'M'): number => SIZES.findIndex((_, k) => bitsOf(s, k + 1) <= roomOf(k + 1, least)) + 1;
/** 글을 담은 QR. 너무 길면 null. at: 크기와 수준, 마스크를 정해 만든다(시험) */
export function qrOf(s: string, least: Level = 'M', at: { version?: number; level?: Level; mask?: number } = {}): Qr | null {
  const fits = (v: number, l: Level): boolean => bitsOf(s, v) <= roomOf(v, l);
  const version = at.version ?? versionFor(s, at.level ?? least);
  if (!version || !fits(version, at.level ?? least)) return null;
  const level = at.level ?? LEVELS.reduce((m, l) => (LEVELS.indexOf(l) > LEVELS.indexOf(m) && fits(version, l) ? l : m), least);
  const n = sideOf(version);
  const [cells, fixed] = [new Uint8Array(n * n), new Uint8Array(n * n)];
  const set = (r: number, c: number, on: boolean | number): void => { if (r < 0 || c < 0 || r >= n || c >= n) return; cells[r * n + c] = +on; fixed[r * n + c] = 1; };
  // ── 정해진 무늬 ──
  for (let k = 0; k < n; k++) { set(6, k, k % 2 === 0); set(k, 6, k % 2 === 0); }
  for (const [r0, c0] of [[3, 3], [3, n - 4], [n - 4, 3]] as const) for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) { const d = Math.max(Math.abs(r), Math.abs(c)); set(r0 + r, c0 + c, d !== 2 && d !== 4); }
  const mids = centres(version);
  for (const r0 of mids) for (const c0 of mids) {
    // 찾기 무늬와 겹치는 세 귀에는 없다
    if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === n - 7) || (r0 === n - 7 && c0 === 6)) continue;
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(r0 + r, c0 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  }
  const format = (mask: number): void => {
    const v = checked((MARK[level] << 3) | mask, 0x537, 10) ^ 0x5412;
    for (let k = 0; k < 15; k++) {
      const on = (v >> k) & 1;
      // 왼쪽 위 귀를 돌아가며 한 벌, 다른 두 귀에 한 벌
      if (k < 8) set(k < 6 ? k : k + 1, 8, on); else set(8, k === 8 ? 7 : 14 - k, on);
      if (k < 8) set(8, n - 1 - k, on); else set(n - 15 + k, 8, on);
    }
    set(n - 8, 8, 1);
  };
  format(0);
  if (version > 6) { const v = checked(version, 0x1f25, 12); for (let k = 0; k < 18; k++) { const [a, b] = [Math.floor(k / 3), n - 11 + (k % 3)]; set(a, b, (v >> k) & 1); set(b, a, (v >> k) & 1); } }
  // ── 글: 오른쪽 아래부터 두 줄씩 위아래로 ──
  const words = wordsOf(s, version, level);
  let k = 0;
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < n; i++) for (const c of [right, right - 1]) { const r = up ? n - 1 - i : i; if (fixed[r * n + c]) continue; cells[r * n + c] = k < 8 * words.length ? (words[k >> 3]! >> (7 - (k % 8))) & 1 : 0; k++; }
  }
  // ── 마스크 ──
  const bare = Uint8Array.from(cells);
  const wear = (mask: number): void => { for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!fixed[r * n + c]) cells[r * n + c] = bare[r * n + c]! ^ +MASKS[mask]!(r, c); format(mask); };
  let best = at.mask ?? 0;
  if (at.mask === undefined) { let least_ = Infinity; for (let m = 0; m < 8; m++) { wear(m); const v = scoreOf(cells, n); if (v < least_) [least_, best] = [v, m]; } }
  wear(best);
  return { side: n, level, version, mask: best, cells };
}
/** 규격의 네 벌점의 합 */
function scoreOf(cells: Uint8Array, n: number): number {
  let sum = 0;
  const looks = [[1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1]];
  for (const turned of [false, true]) {
    const at = (a: number, b: number): number => (turned ? cells[b * n + a]! : cells[a * n + b]!);
    for (let a = 0; a < n; a++) {
      let run = 1;
      for (let b = 1; b <= n; b++) { if (b < n && at(a, b) === at(a, b - 1)) run++; else { if (run >= 5) sum += run - 2; run = 1; } }
      for (let b = 0; b + 11 <= n; b++) for (const l of looks) if (l.every((v, i) => at(a, b + i) === v)) sum += 40;
    }
  }
  for (let r = 0; r + 1 < n; r++) for (let c = 0; c + 1 < n; c++) { const v = cells[r * n + c]; if (v === cells[r * n + c + 1] && v === cells[(r + 1) * n + c] && v === cells[(r + 1) * n + c + 1]) sum += 3; }
  const dark = cells.reduce((m, v) => m + v, 0) / (n * n);
  return sum + 10 * Math.floor(Math.abs(20 * dark - 10) + 1e-9);
}
/** 둘레에 비워 둘 칸 */
export const QUIET = 4;
/** 검은 칸을 줄마다 이어 그린 길과, 여백까지 넣은 viewBox. 배율이 달라도 이음매가 보이지 않게 한 줄을 한 네모로 */
export function qrPath({ side: n, cells }: Pick<Qr, 'side' | 'cells'>): { d: string; view: string } {
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!cells[r * n + c] || (c && cells[r * n + c - 1])) continue;
    let e = c;
    while (e < n && cells[r * n + e]) e++;
    d += `M${c} ${r}h${e - c}v1H${c}z`;
  }
  return { d, view: `${0 - QUIET} ${0 - QUIET} ${n + 2 * QUIET} ${n + 2 * QUIET}` };
}
