/**
 * 화면 글 만들기(순수 함수): 크기·시간·숫자·좌표·파일 이름.
 */

/** 열기 상자 accept(대소문자 확장자 모두) */
export const SKP_ACCEPT = '.skp,.SKP';

/** 자릿수마다의 셈틀(620차): `toLocaleString`에 옵션을 주면 수 하나마다 새로 만들어, 표와 CSV를 크게 낼 때 그 시간이 대부분이었다 */
const plain: Intl.NumberFormat[] = [];
const grouped: Intl.NumberFormat[] = [];

/** 바이트 수 → "12.3 KB" */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${Math.round(n)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  // 507차: 반올림해 1024가 되면 다음 단위로(전에는 1 MiB 바로 아래 512바이트가 「1,024 KB」)
  while (Math.round(v) >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return `${(grouped[digits] ??= new Intl.NumberFormat('ko-KR', { maximumFractionDigits: digits })).format(Number(v.toFixed(digits)))} ${units[i]}`;
}

/** 밀리초 → "45 ms" · "1.2초" · "1분 5초" */
export function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  // 507차: 반올림해 다음 단위가 되는 값은 그 단위로(전에는 999.5 ms가 「1000 ms」, 59.95초가 「60초」)
  if (ms < 999.5) return `${Math.max(0, Math.round(ms))} ms`;
  const s = ms / 1000;
  if (s < 59.95) return `${Number(s.toFixed(s < 10 ? 2 : 1))}초`;
  // 266차: 초를 먼저 반올림한다(나머지 초만 반올림하면 119.6초가 「1분 60초」였다)
  const r = Math.round(s);
  return `${Math.floor(r / 60)}분 ${r % 60}초`;
}

/**
 * 숫자 → 글(소수 digits 자리까지, 끝 0 없이). 308차: 천 단위 쉼표 없이 — 같은 길이의 측정 띠·선택 탭(formatLength)과 같은 꼴이고,
 * 정보 탭·아래 띠의 「2,000」을 독일어 화면(소수 쉼표)이 2로 읽어 측정값 칸에 붙여 넣으면 2 mm였다(271차 결정 거리). 셈 수는 fmtCount(쉼표 그대로)
 */
export function fmtNum(v: number | undefined | null, digits = 3): string {
  if (v === undefined || v === null || !Number.isFinite(v)) return '—';
  const r = Number(v.toFixed(digits));
  return Object.is(r, -0) ? '0' : (plain[digits] ??= new Intl.NumberFormat('ko-KR', { maximumFractionDigits: digits, useGrouping: false })).format(r);
}

/**
 * 재질 불투명도(α 0~1) → "40 %". 400차(399차 북쪽 각 꼴): 재질 정보는 반투명(α < 0.999)일 때만 이 행을 그리는데 정수 %로만 반올림해
 * α 0.995~0.999가 「100 %」(불투명 기본값 글), 0 < α < 0.005가 「0 %」였다. 100 %·0 %에서 0.5 % 안이면 유효 숫자 둘까지 자리를 늘린다(6자리까지)
 */
export function opacityText(a: number): string {
  const p = a * 100;
  const off = Math.min(Math.abs(p), Math.abs(100 - p));
  return `${fmtNum(p, off < 0.5 ? Math.min(6, 1 + Math.ceil(-Math.log10(off))) : 0)} %`;
}

/** 개수 → "1,234" */
export function fmtCount(n: number | undefined | null): string {
  if (n === undefined || n === null || !Number.isFinite(n)) return '—';
  return Math.round(n).toLocaleString('ko-KR');
}

/** 화면 언어 → 이름 차례 견주개(언어마다 한 번 만든다) */
const collators = new Map<string, Intl.Collator>();

/**
 * 348차: 사람에게 보이는 이름 목록의 차례(최근 문서·재질·정의별 개수 — 같은 시각·같은 수끼리)를 가르는 한곳.
 * 화면 언어(번역층이 적는 html lang — 측정값 칸 소수 쉼표·인쇄 날짜와 같은 자리)의 Intl.Collator(numeric): 「T2 < t3 < T10」·「Part9 < Part10」·「a < B < é」.
 * 전에는 지역 인자 없는 비교(실행 환경 기본 지역 — ko_KR 셸·C.UTF-8 CI·브라우저 UI 언어마다 차례가 달랐다)나 옵션 없는 'ko'(숫자 글자 차례 「Part10 < Part9」)였다.
 * DOM이 없거나(Node 시험·워커) 모르는 꼬리표면 'ko'(목록 [화면 언어, 'ko'] — 받치는 첫 언어를 고른다). 같다고 보면 글자 차례로 끝까지 가른다(차례가 늘 하나)
 */
export function nameOrder(a: string, b: string): number {
  const lang = (typeof document !== 'undefined' && document.documentElement?.lang) || 'ko';
  let c = collators.get(lang);
  if (!c) {
    try {
      c = new Intl.Collator([lang, 'ko'], { numeric: true });
    } catch {
      /* 꼴이 틀린 꼬리표 */
      c = new Intl.Collator('ko', { numeric: true });
    }
    collators.set(lang, c);
  }
  return c.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}

/** 점 → "x, y, z" */
export function fmtPt(p: readonly number[] | undefined | null, digits = 3): string {
  if (!p) return '—';
  return `${fmtNum(p[0], digits)}, ${fmtNum(p[1], digits)}, ${fmtNum(p[2], digits)}`;
}

/** RGBA(0~1) → CSS rgb() */
export function rgbCss(c: readonly number[]): string {
  const ch = (x: number | undefined): number => Math.round(Math.min(1, Math.max(0, x ?? 0)) * 255);
  return `rgb(${ch(c[0])}, ${ch(c[1])}, ${ch(c[2])})`;
}

/** 경로를 뺀 파일 이름 */
export function baseName(name: string): string {
  return name.replace(/^.*[\\/]/, '');
}

/**
 * 355차: 주소로 받은 파일 이름 — 서버 이름(Content-Disposition의 filename*=UTF-8''… > filename) > 주소 경로 끝(%풀기). 못 정하면 ''.
 * 머리 값은 브라우저가 바이트를 latin1 글자로 주므로 날 UTF-8 filename은 다시 UTF-8로 푼다(풀리지 않으면 그대로 — latin1 이름).
 * 마지막 마디만(경로 나눔 앞은 버림)·제어 글자는 걷는다. 506차(STEP 352차 꼴): 따옴표 안 이름은 `;`·`\"`까지 통째로(전에는 `;`에서 잘림), filename*가 UTF-8로
 * 풀리지 않으면(깨진 %·다른 문자 집합 — RFC 8187은 보내는 쪽에 UTF-8만 둠) filename, 그것도 없으면 주소 끝
 */
export function downloadName(cd: string | null, path: string): string {
  const star = /filename\*\s*=\s*[^']*'[^']*'([^;\s]+)/i.exec(cd ?? '')?.[1];
  const m = /filename\s*=\s*(?:"((?:[^"\\]|\\.)*)"|"?([^";]+))/i.exec(cd ?? '');
  const plain = m?.[1]?.replace(/\\(["\\])/g, '$1') ?? m?.[2];
  const open = (v: string, bad: string): string => {
    try {
      return decodeURIComponent(v);
    } catch {
      return bad;
    }
  };
  const name = (v: string): string => baseName(v).replace(/[\x00-\x1f\x7f]/g, '').trim();
  return (star && name(open(star, ''))) || (plain && name(open(escape(plain), plain))) || name(open(path, path));
}

/** 파일 이름의 확장자(소문자, 점 없이). 없으면 '' */
export function fileExtension(name: string): string {
  const m = /\.([^.]+)$/.exec(baseName(name));
  return m ? m[1]!.toLowerCase() : '';
}

/** 확장자를 뺀 이름(그림 저장 이름 등) */
export function stripExtension(name: string): string {
  const b = baseName(name);
  const i = b.lastIndexOf('.');
  return i > 0 ? b.slice(0, i) : b;
}

/** SketchUp 확장자인지 */
export function isSkpName(name: string): boolean {
  return fileExtension(name) === 'skp';
}
