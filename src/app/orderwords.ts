/**
 * 600차: 업체의 견본 표에서 머리 줄을 찾고, 머리 글마다 재단 의뢰표(order.ts)의 어느 칸인지 맞춘다(순수 셈). 화면은 ordersample.ts, 표를 읽는 것은 convert/tableread.ts다
 *
 * - 머리 글을 아는 낱말로 남김없이 나눌 수 있을 때만 맞춘다(한국어 · 영어 · 독일어 · 일본어 · 중국어). 모르는 낱말이 하나라도 섞이면 모르는 칸이다: 「길이 합계」를 길이로 읽지 않는다
 * - 뜻이 하나인 것만 저절로 맞춘다(sure). 앱이 정할 수 없는 것은 고를 것들만 알려 준다(ask): 「가로」와 「세로」는 길이와 폭 가운데 어느 것인지, 「길이」는 재단한 크기인지 마감한 크기인지 업체마다 다르다
 * - 사람이 하나를 고르면 그 때문에 하나만 남는 칸은 따라 정한다(settle): 「가로」가 재단 길이면 「세로」는 재단 폭이다
 * - 괄호 안의 단위(mm · cm · in)는 떼어 크기의 단위로 쓴다
 * - 머리 줄은 아는 말이 가장 많은 줄이다. 「엣지」 아래에 「상 · 하 · 좌 · 우」가 있는 두 줄 머리는 위아래를 이어 읽는다
 */
import { type Grid, reader, widthOf } from '../convert/tableread';
import { uiText } from './i18n';
import { type Field, FIELDS } from './order';
/** 낱말의 뜻마다 다섯 언어의 말(ANY는 뜻을 바꾸지 않는 말). 라틴 글자의 말은 낱말째 견주고, 한글 · 가나 · 한자는 띄지 않은 글도 나눈다. 앱의 화면 글이 아니라 자료다 */
import WORDS from './orderwords.json';

const ORDER = Object.keys(WORDS) as (keyof typeof WORDS)[];

export type Guess = { sure: Field } | { ask: readonly Field[] } | null;
const [SAW, FINAL]: [readonly Field[], readonly Field[]] = [['sawLong', 'sawWide'], ['long', 'wide']];
const SIDES: readonly Field[] = ['top', 'low', 'left', 'right'];
/** 뜻의 모임 → 칸. 「?」로 시작하면 사람이 고를 것들이다. 뜻은 WORDS의 차례로 적는다 */
const RULES: Record<string, string> = {
  NO: 'no', SEQ: '? no', 'NO PART': 'no', NAME: 'name', PART: '? name no', 'NAME PART': 'name', 'NO SEQ': '? no',
  'NO FURN': 'furn', 'NAME FURN': 'suite', FURN: '? suite furn', 'PART FURN': '? suite furn',
  MAT: 'mat', 'NAME MAT': 'mat', 'PART MAT': 'mat', 'NO MAT': '? mat', COLOR: '? mat', 'NAME COLOR': '? mat', 'MAT COLOR': 'mat',
  THICK: 'thick', 'MAT THICK': 'thick', 'PART THICK': 'thick', 'THICK FIN': 'thick', 'THICK CUT': 'thick',
  LEN: '? sawLong long', WID: '? sawWide wide', AMB: '? sawLong sawWide long wide', 'PART LEN': '? sawLong long', 'PART WID': '? sawWide wide', 'LEN AMB': '? sawLong long', 'WID AMB': '? sawWide wide',
  'LEN CUT': 'sawLong', 'WID CUT': 'sawWide', 'LEN AMB CUT': 'sawLong', 'WID AMB CUT': 'sawWide', 'LEN AMB FIN': 'long', 'WID AMB FIN': 'wide', 'AMB CUT': '? sawLong sawWide', 'LEN FIN': 'long', 'WID FIN': 'wide', 'AMB FIN': '? long wide',
  COUNT: 'count', 'PART COUNT': 'count', 'PART N': 'count', GRAIN: 'grain', 'MAT GRAIN': 'grain', UNIT: '? unit', NOTE: 'note',
  EDGE: '? tape longs shorts top low left right', 'EDGE TOP': 'top', 'EDGE LOW': 'low', 'EDGE LEFT': 'left', 'EDGE RIGHT': 'right', TOP: '? top', LOW: '? low', LEFT: '? left', RIGHT: '? right',
  'MAT EDGE': 'tape', 'COLOR EDGE': '? tape', 'NAME EDGE': '? tape', 'NO EDGE': '? tape',
  'COUNT EDGE': '? longs shorts', 'N EDGE': '? longs shorts', 'COUNT EDGE LONG': 'longs', 'N EDGE LONG': 'longs', 'COUNT EDGE SHORT': 'shorts', 'N EDGE SHORT': 'shorts',
  'EDGE LONG': '? longs top low', 'EDGE SHORT': '? shorts left right', LONG: '? longs top low', SHORT: '? shorts left right', 'LEN EDGE': '? longs top low', 'WID EDGE': '? shorts left right', 'AMB EDGE': '? longs shorts top low left right',
  HOLE: '? holes', 'COUNT HOLE': 'holes', 'N HOLE': 'holes', GROOVE: '? grooves', 'COUNT GROOVE': '? grooves', 'N GROOVE': '? grooves',
  WHO: '? text', 'NAME WHO': '? text', 'NO WHO': '? text', DATE: '? text', 'WHO DATE': '? text',
};
const guessOf = (rule: string): Guess => (rule.startsWith('? ') ? { ask: rule.slice(2).split(' ') as Field[] } : { sure: rule as Field });

const LATIN = /^[\p{Script=Latin}\p{M}]+$/u;
let words: Map<string, keyof typeof WORDS> | null = null;
const lexicon = (): Map<string, keyof typeof WORDS> => (words ??= new Map(ORDER.flatMap((k) => WORDS[k].split(' ').map((w) => [w, k] as const))));
/** 이어 적은 글을 아는 말로 남김없이 나눈다. 가장 적은 수로. 라틴 글자의 겹말(Zuschnittlänge)은 넷째 글자부터의 말만 잇는다 */
function pieces(s: string): string[] | null {
  const all = lexicon();
  if (all.has(s)) return [s];
  const min = LATIN.test(s) ? 4 : 1;
  const best: (string[] | null)[] = [[]];
  for (let to = 1; to <= s.length; to++) {
    best.push(null);
    for (let from = Math.max(0, to - 16); from <= to - min; from++) {
      const [head, word] = [best[from], s.slice(from, to)];
      if (head && all.has(word) && (!best[to] || head.length + 1 < best[to]!.length)) best[to] = [...head, word];
    }
  }
  return best[s.length]!;
}
/** 이보다 긴 글은 머리 글이 아니라 설명이다 */
const LONGEST = 60;
const MM = { mm: 'mm', 밀리미터: 'mm', cm: 'cm', 센티미터: 'cm', in: 'in', inch: 'in', inches: 'in', zoll: 'in' } as const;
type SizeUnit = (typeof MM)[keyof typeof MM];

/** 머리 글 하나: 어느 칸인가와, 적혀 있는 크기의 단위 */
export function guess(head: string): { guess: Guess; unit: SizeUnit | null } {
  let unit: SizeUnit | null = null;
  const norm = head.normalize('NFKC').toLowerCase();
  // 앱이 스스로 적은 머리 글(한국어와 지금 언어). 「단위」는 업체의 표에서는 「EA」나 「장」일 때가 많아 묻는다
  for (const [k, label] of Object.entries(FIELDS) as [Field, string][]) if (k !== 'text' && k !== 'blank' && k !== 'unit' && (norm === label || norm === uiText(label).normalize('NFKC').toLowerCase())) return { guess: { sure: k }, unit };
  if (norm.length > LONGEST) return { guess: null, unit };
  const bare = norm.replace(/[([{]\s*([^()[\]{}]*?)\s*[)\]}]/g, (all, inner: string) => {
    if (!Object.hasOwn(MM, inner)) return all;
    unit = MM[inner as keyof typeof MM];
    return ' ';
  }).replace(/[\s,/](mm|cm|inch|inches|zoll)\s*$/, (_, u: keyof typeof MM) => { unit = MM[u]; return ''; });
  const read = (s: string): Guess => {
    const senses = new Set<keyof typeof WORDS>();
    const spans = new Set<string>();
    let digit = false;
    // 「가로 × 세로」와 「길이 + 폭」은 한 칸에 둘을 적는 것이다
    if (/[×*+&]/.test(s)) return null;
    // 「수 량」 · 「무늬 방향」: 한글과 한자 사이의 빈칸은 없는 것으로 본다
    for (const run of s.replace(/([^\p{Script=Latin}\d\p{P}\p{S}\s])\s+(?=[^\p{Script=Latin}\d\p{P}\p{S}\s])/gu, '$1').replace(/#/g, ' no ').match(/[\p{Script=Latin}\p{M}]+|\d+|[^\p{Script=Latin}\p{M}\d\s\p{P}\p{S}]+/gu) ?? []) {
      if (/^\d/.test(run)) {
        if (digit || run.length > 1) return null;
        digit = true;
        continue;
      }
      const got = pieces(run);
      if (!got) return null;
      for (const w of got) {
        const k = lexicon().get(w)!;
        senses.add(k);
        if (k === 'AMB' && w.length > 1) spans.add(w);
      }
    }
    // 「가로/세로」. 「가로(W)」는 하나다
    if (spans.size > 1) return null;
    senses.delete('ANY');
    const key = ORDER.filter((k) => senses.has(k)).join(' ');
    // 「L1 · L2 · W1 · W2」와 「엣지 1」: 몇째 변인가. 어느 변이 첫째인지는 업체가 정한다
    if (digit) return /^(?:LEN|LONG|LEN EDGE|EDGE LONG)$/.test(key) ? { ask: ['top', 'low'] } : /^(?:WID|AMB|SHORT|WID EDGE|EDGE SHORT|AMB EDGE)$/.test(key) ? { ask: ['left', 'right'] } : key === 'EDGE' ? { ask: SIDES } : null;
    return Object.hasOwn(RULES, key) ? guessOf(RULES[key]!) : null;
  };
  // 「엣지(상)」은 괄호 안까지, 「수량(EA)」는 어느 쪽으로도, 「길이(결 방향)」은 읽지 않는다
  return { guess: read(bare), unit };
}

/** 견본의 칸 하나 */
export interface SampleColumn {
  head: string;
  /** 머리 줄 아래의 첫 값 */
  value: string;
  guess: Guess;
  unit: SizeUnit | null;
}
/** 머리 줄이 몇째 줄이고(grid.rows의 차례) 두 줄인가 */
export interface Spot {
  row: number;
  two: boolean;
}
const NUMERIC = /^[-+]?[\d\s.,]*\d[\d\s.,]*$/;

/** 그 줄을 머리로 읽은 칸들. 표의 양옆에 비워 둔 칸은 뺀다 */
export function columnsAt(g: Grid, { row, two }: Spot): SampleColumn[] {
  const at = g.rows[row]?.at;
  if (at === undefined) return [];
  const cell = reader(g);
  const wide = widthOf(g);
  const below = g.rows.filter((r) => r.at > at + (two ? 1 : 0)).slice(0, 200);
  const out: SampleColumn[] = [];
  let group = '';
  for (let x = 0; x < wide; x++) {
    let head = cell(x, at).text;
    if (two) {
      const sub = cell(x, at + 1).text;
      // 나눔표로 적은 글에는 합친 칸이 없다: 비어 있으면 왼쪽의 것이 이어진다. 아래도 비었으면 무리가 끝난다
      if (head || !sub) group = head;
      else head = group;
      if (sub && sub !== head) head = head ? `${head} ${sub}` : sub;
    }
    const flat = head.replace(/\s+/g, ' ');
    out.push({ head: flat, value: below.find((r) => r.cells[x])?.cells[x] ?? '', ...guess(flat) });
  }
  // 양 끝에서 머리 글도 값도 없는 칸
  const used = out.map((c) => !!(c.head || c.value));
  return out.slice(Math.max(0, used.indexOf(true)), used.lastIndexOf(true) + 1);
}
/** 「폭 · 높이」처럼 길이가 없는 표에서는 폭도 어느 쪽인지 알 수 없다 */
export function sampleColumns(g: Grid, spot: Spot): SampleColumn[] {
  const l = columnsAt(g, spot);
  const fields = (c: SampleColumn): readonly Field[] => (!c.guess ? [] : 'sure' in c.guess ? [c.guess.sure] : c.guess.ask);
  const both = l.some((c) => fields(c).includes('sawLong') && fields(c).includes('sawWide'));
  const long = l.some((c) => { const f = fields(c); return (f.includes('sawLong') || f.includes('long')) && !f.includes('sawWide') && !f.includes('wide'); });
  return !both || long ? l : l.map((c) => (c.guess && 'ask' in c.guess && c.guess.ask.join() === 'sawWide,wide' ? { ...c, guess: { ask: [...SAW, ...FINAL] } } : c));
}

const worth = (l: readonly SampleColumn[]): number => l.reduce((n, c) => n + (!c.guess ? 0 : 'sure' in c.guess ? 2 : 1), 0);
/** 머리 줄을 찾는다: 아는 말이 가장 많은 줄(뜻이 하나인 것은 둘로 센다). 같으면 한 줄인 것, 위의 것. 아는 말이 둘보다 적으면 찾지 못한 것이다 */
export function findHead(g: Grid): (Spot & { worth: number }) | null {
  let best: (Spot & { worth: number }) | null = null;
  const cell = reader(g);
  const wide = widthOf(g);
  // 채워 넣은 견본이면 줄이 많다. 머리는 앞에 있다
  g.rows.slice(0, 60).forEach(({ at }, row) => {
    const line = (y: number): string[] => Array.from({ length: wide }, (_, x) => { const c = cell(x, y); return c.own ? c.text : ''; });
    const own = line(at);
    if (own.filter(Boolean).length < 2 || own.some((s) => NUMERIC.test(s) && !/^\d$/.test(s))) return;
    const one = worth(columnsAt(g, { row, two: false }).filter((c, i, l) => !c.head || c.head !== l[i - 1]?.head));
    const under = line(at + 1).filter(Boolean);
    // 아래 줄에 수가 있으면 값이다
    const two = under.length && !under.some((s) => NUMERIC.test(s)) ? worth(columnsAt(g, { row, two: true })) : 0;
    for (const [value, both] of [[one, false], [two, true]] as const) if (value > (best?.worth ?? 1)) best = { row, two: both, worth: value };
  });
  return best;
}

/** 사람이 i째 칸을 정한 뒤, 그 때문에 하나만 남은 칸을 따라 정한다. picks: 칸마다 정한 것(아직이면 null). 정한 것은 바꾸지 않는다 */
export function settle(cols: readonly SampleColumn[], picks: readonly (Field | null)[], i: number): (Field | null)[] {
  const out = [...picks];
  const field = out[i];
  const basis = field && (SAW.includes(field) ? SAW : FINAL.includes(field) ? FINAL : SIDES.includes(field) ? SIDES : null);
  if (!basis) return out;
  const mine = cols[i]!.guess;
  const many = mine && 'ask' in mine ? mine.ask.length : 0;
  for (let again = true; again; ) {
    again = false;
    cols.forEach((c, k) => {
      if (out[k] || !c.guess || !('ask' in c.guess)) return;
      const own = c.guess.ask.filter((f) => basis.includes(f));
      const left = own.filter((f) => !out.includes(f));
      // 변은 「상」이 위쪽 변이라고 정했을 때만 「하」도 아래쪽 변이다. 재질일 수도 있는 「엣지」는 남은 변으로 보지 않는다
      if (left.length === 1 && (basis !== SIDES || (own.length === c.guess.ask.length && own.length === many))) {
        out[k] = left[0]!;
        again = true;
      }
    });
  }
  return out;
}
