/**
 * 248차: 포인터 취소(WCAG 2.5.2 Pointer Cancellation) — 한 포인터로 하는 기능이 누르는 순간(pointerdown·mousedown·touchstart)에 끝나면 안 된다.
 * 통과: ① 누름에서 끝내지 않음(결과는 click·pointerup), ② 떼기 전에 밖으로 빼면(옮기면) 취소, ③ 끝난 뒤 되돌릴 수 있음(다시 누름·되돌리기),
 * ④ 꼭 누르는 순간(끌기 시작·누른 채 조이스틱·길게 누르기·둘째 손가락). 셈 밖: 결과 없이 끌기 시작·깃발만 바꾸는 것, 듣기 떼기, 코어 패키지 안 사건.
 * 바깥 누름으로 메뉴·목록·안내를 닫는 것은 ③ — 닫으며 값을 버리거나 일을 실행하면 셈 안.
 * 감사 표(PRESS — 줄 번호는 .runtime/r248/progress.md 표)와 src의 누름 사건 자리를 소스 글로 대 보고 — 표 밖에 새 자리가 생기면(없어지면) 실패한다 —
 * 줄마다 판정 근거(누름 몸통에 결과 부름이 없고 짝인 뗌·click에 있음, 되돌리는 길, 바깥 누름 닫기가 버리는 값 없음)를 소스 글로 본다.
 * 248차는 어기는 자리가 없어 고친 것이 없다(누름에서 끝나는 자리의 실제 사건 동작은 measure·picklist·shortcuts 시험이 본다).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decomment } from '../decomment';

// ───────────────────────── 감사 표 ─────────────────────────

type Pass = '①' | '②' | '③' | '④';
interface Row {
  what: string;
  /** 누름에서 하는 일(결과가 생기나) */
  does: string;
  /** 통과 근거(여럿) — 셈 밖이면 비움 */
  pass: Pass[];
  /** 셈 밖이면 까닭 */
  out?: string;
  /** 바깥 누름 닫기면 닫으며 버리는 것(없으면 '없음') */
  outside?: string;
  /** 소스 글에서 그 자리 줄 */
  code: RegExp;
}

/** progress.md 표 1~12줄(누름 사건 자리마다 한 줄) */
const PRESS: Record<number, Row> = {
  1: {
    what: '측정 띠 방향 잠금 버튼(손가락·펜 — 마우스는 click)',
    does: '방향 잠금 켜고 끔·잠글 방향 줄 열고 닫음',
    pass: ['③', '④'],
    code: /^\s*measureLock\.addEventListener\('pointerdown', \(e\) => \{$/,
  },
  2: {
    what: '3D 보기 캔버스(앱 엿보기)',
    does: '장면 재생 멈춤·누른 자리 기록',
    pass: ['③', '④'],
    code: /^\s*cv\.addEventListener\('pointerdown', \(e\) => \{$/,
  },
  // 3(뷰 큐브 — 앱 깃발)은 508차에 4로 합침(깃발은 뗄 때 적는다)
  4: {
    what: '3D 보기 바탕 캡처(뷰 큐브 누름·마우스 가운데 단추 두 번)',
    does: '큐브는 장면 재생 멈춤·누른 자리 기록뿐(깃발·되돌리기는 뗌 — 508차), 가운데 두 번째 누름은 넓힌 시야각 되돌리기(코어 fit과 같은 누름)',
    pass: ['①', '③'],
    code: /^\s*'pointerdown',$/,
  },
  5: {
    what: '패널 가르개',
    does: '끌기 시작(붙잡기·눌림 꼴) — 크기는 pointermove·누르기 단계는 click',
    pass: [],
    out: '끌기 시작·눌림 꼴만',
    code: /^\s*el\.addEventListener\('pointerdown', \(e\) => \{$/,
  },
  6: {
    what: '걷기 조이스틱',
    does: '누른 자리로 걷기 입력 시작',
    pass: ['④'],
    code: /^\s*this\.el\.addEventListener\('pointerdown', \(e\) => \{$/,
  },
  7: {
    what: '바깥 누르기 닫기(closeOutside — 앱 메뉴·겹친 것 목록)',
    does: '메뉴·목록 닫기',
    pass: ['③'],
    outside: '없음 — 메뉴 떼기·aria-expanded, 목록은 줄 미리 강조를 지금 고른 것으로 되돌림(고른 것 그대로)',
    code: /^\s*window\.addEventListener\('pointerdown', away, true\);$/,
  },
  8: {
    what: '바깥 누르기 듣기 떼기',
    does: '—',
    pass: [],
    out: '사건을 듣지 않는 자리(듣기 떼기)',
    code: /^\s*window\.removeEventListener\('pointerdown', away, true\);$/,
  },
  9: {
    what: '줄자·각도기 캔버스(onDown)',
    does: '누름 기록·조준 타이머·고르기 상자 준비 — 점·상자는 뗌에서',
    pass: ['①', '②'],
    code: /^\s*on<PointerEvent>\(cv, 'pointerdown', \(e\) => this\.onDown\(e\)\);$/,
  },
  10: {
    what: '잠글 방향 고르기 줄(손가락·펜 — 마우스·키보드는 click)',
    does: '고른 방향으로 잠금 — 줄은 그 탭의 click에서 닫음(141차)',
    pass: ['③', '④'],
    code: /^\s*m\.addEventListener\('pointerdown', \(e\) => \{$/,
  },
  11: {
    what: '겹친 것 목록 3D 보기 누름(onDown)',
    does: '마우스 오른쪽 단추 기록(목록은 뗌에서)·손가락 길게 누르기 타이머',
    pass: ['①', '②', '④'],
    code: /^\s*cv\.addEventListener\('pointerdown', \(e\) => this\.onDown\(e\)\);$/,
  },
  12: {
    what: '바로 가기 안내 어두운 바탕(마우스 — 손가락·펜은 click)',
    does: '바로 가기 안내 닫기',
    pass: ['①', '③'],
    outside: '없음 — 읽기만 하는 안내(값·입력 칸 없음), 다시 열기(?·앱 설정 메뉴)',
    code: /^\s*backdrop\.addEventListener\('pointerdown', \(e\) => \{$/,
  },
  // 610차
  13: {
    what: '발주 목록(누르는 중인지만 적는다)',
    does: '없음 — 칸을 고친 뒤의 다시 그리기를 손을 뗄 때까지 미룬다. 끊긴 누름(pointercancel)에도 푼다',
    pass: ['④'],
    code: /^\s*body\.addEventListener\('pointerdown', \(\) => \{$/,
  },
  // 619차
  14: {
    what: '「판 부품」 탭의 창들(누르는 중인지만 적는다)',
    does: '없음 — 칸을 고친 뒤의 다시 그리기를 누른 단추의 일이 끝날 때까지 미룬다. 끊긴 누름(pointercancel)에도, 손을 뗀 것을 다른 창이 가져가도 푼다',
    pass: ['④'],
    code: /^\s*\['pointerdown', \(e\) => \{ if \(\(e as PointerEvent\)\.button === 0\) pressed = /,
  },
};

/** src의 누름 사건 자리 — 파일(src 기준) → 표 줄(파일 안 차례) */
const FILES: Record<string, number[]> = {
  'app/app.ts': [1, 2, 4, 5],
  'app/joystick.ts': [6],
  'app/kbd.ts': [7, 8],
  'app/measure.ts': [9, 10],
  'app/picklist.ts': [11],
  'app/shortcuts.ts': [12],
  'app/stockview.ts': [13],
  'app/press.ts': [14],
};

const SRC = resolve(__dirname, '../../src');
const ROWS = Array.from({ length: 14 }, (_, i) => i + 1).filter((n) => n !== 3);
/** 누름 사건 글(따옴표·백틱 안) */
const DOWN = /(['"`])(?:pointerdown|mousedown|touchstart)\1/;
/** 사건 속성 꼴(대입·h() 속성·HTML 글) */
const PROP = /\bon(?:pointerdown|mousedown|touchstart)\b/g;
/** 주석을 뺀 소스 글(줄 차례는 그대로 — status247 꼴) */
const code = decomment;
const read = (f: string): string => code(readFileSync(resolve(SRC, f), 'utf8'));
/** marker(그대로의 글) 뒤 첫 「{」부터 짝 「}」까지의 몸통 */
const body = (src: string, marker: string): string => {
  const at = src.indexOf(marker);
  expect(at, marker).toBeGreaterThanOrEqual(0);
  const open = src.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  return '';
};

describe('248차 감사 표 — 누름 사건 자리(소스 글)', () => {
  it('src의 누름 사건 자리가 모두 표(FILES)에 들고 그 줄이 판정을 가진다 — 새 자리는 표에 더해야 통과, 속성 꼴은 없다', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    expect(files.length).toBeGreaterThan(40);
    const found: Record<string, string[]> = {};
    const props: string[] = [];
    for (const f of files) {
      const s = read(f);
      const lines = s.split('\n').filter((l) => DOWN.test(l));
      if (lines.length) found[f] = lines;
      for (const m of s.matchAll(PROP)) props.push(`${f}: ${m[0]}`);
    }
    expect(Object.fromEntries(Object.entries(found).map(([f, l]) => [f, l.length]))).toEqual(Object.fromEntries(Object.entries(FILES).map(([f, rows]) => [f, rows.length])));
    for (const [f, rows] of Object.entries(FILES)) rows.forEach((n, i) => expect(found[f]?.[i], `표 ${n}번 줄 — ${f}`).toMatch(PRESS[n]!.code));
    expect(props).toEqual([]);
    // 표 줄: 1~12(3 빼고)가 자리마다 하나씩, 통과면 근거, 셈 밖이면 까닭
    expect(Object.keys(PRESS).map(Number)).toEqual(ROWS);
    expect(
      Object.values(FILES)
        .flat()
        .sort((a, b) => a - b),
    ).toEqual(ROWS);
    for (const [n, r] of Object.entries(PRESS)) expect(!!r.what && !!r.does && (r.pass.length > 0) !== !!r.out, n).toBe(true);
    // 610차 +1 통과(누르는 순간 하는 일이 없다 — ④)
    // 셈: 자리 12 = 통과 10·셈 밖 2·실패 0(508차 — 3을 4로 합침), 근거 ① 4·② 2·③ 6·④ 6, 바깥 누름 닫기 2(버리는 값 없음)
    const rows = Object.values(PRESS);
    expect([rows.filter((r) => r.pass.length).length, rows.filter((r) => r.out).length]).toEqual([11, 2]);
    const by = (p: Pass): number => rows.filter((r) => r.pass.includes(p)).length;
    expect([by('①'), by('②'), by('③'), by('④')]).toEqual([4, 2, 6, 7]);
    const outside = rows.filter((r) => r.outside);
    expect(outside.length).toBe(2);
    for (const r of outside) expect(r.outside).toMatch(/^없음 — /);
    // 셈이 비지 않는 대조: 따옴표 든 사건 글·속성 꼴은 잡고, 주석 속 낱말은 잡지 않는다
    expect(DOWN.test(`a.addEventListener("mousedown", f)`) && DOWN.test('on(el, `touchstart`, f)')).toBe(true);
    expect([...code('b.onpointerdown = f; // c.onmousedown').matchAll(PROP)].map((m) => m[0])).toEqual(['onpointerdown']);
    expect(code("// 창 캡처 'pointerdown'\nconst a = 1;")).not.toMatch(DOWN);
  });

  it('판정 근거: 누름 몸통에 결과가 없고 뗌·click이 하며(①②), 되돌리는 길(③)·누른 채 멈춤(④)이 있고, 바깥 누름 닫기는 값을 버리지 않는다', () => {
    const app = read('app/app.ts');
    const measure = read('app/measure.ts');
    const pick = read('app/picklist.ts');
    const sc = read('app/shortcuts.ts');
    // 9 줄자·각도기: 점은 끌지 않은 뗌(onUp)·조준 뗌, 고르기 상자는 상자 뗌 — 누름에는 없다. 탭 문턱 넘게 옮기면 누르기가 아니다(②)
    expect(body(measure, '  private onDown(e: PointerEvent): void {')).not.toMatch(/\bplace\(|pickGuides\(/);
    const up = body(measure, '  private onUp(e: PointerEvent, cancel: boolean): void {');
    expect(up).toContain('const tap = !cancel && !pr.moved && !this.cancelTap');
    expect(up).toContain('this.place(p.x, p.y, pr.type, e.shiftKey, n);');
    expect(body(measure, '  private onAimUp(e: PointerEvent, cancel: boolean): void {')).toContain(`this.place(c.x, c.y, 'aim');`);
    expect(body(measure, '  private onBoxDown(e: PointerEvent): void {')).not.toMatch(/pickGuides\(/);
    expect(body(measure, '  private onBoxUp(e: PointerEvent, cancel: boolean): void {')).toContain('this.pickGuides(');
    expect(body(measure, '  private onMove(e: PointerEvent): void {')).toMatch(/if \(!pr\.moved && Math\.hypot\(p\.x - pr\.x, p\.y - pr\.y\) >= tapSlopPx\(pr\.type\)\) \{\s*pr\.moved = true;/);
    // 11 겹친 것 목록: 마우스는 오른쪽 뗌, 손가락은 길게 누른 뒤 — 누름에는 열지 않고, 끌면 버린다(②)
    expect(body(pick, '  private onDown(e: PointerEvent): void {')).not.toMatch(/this\.open\(/);
    expect(body(pick, '  private onUp(e: PointerEvent): void {')).toContain(`this.open(e.clientX, e.clientY, 'mouse');`);
    expect(body(pick, '  private longPress(id: number): void {')).toContain('this.open(p.x, p.y, p.type);');
    const move = body(pick, '  private onMove(e: PointerEvent): void {');
    expect(move).toContain(`>= dragStartPx('mouse')) this.right = null;`);
    expect(move).toContain('>= dragStartPx(p.type)) this.cancelPress();');
    // 12 바로 가기 안내: 마우스만 누름에서 닫고 손가락·펜은 바탕에서 시작한 탭의 click에서(140차), 안내에 값 칸이 없다(③)
    const scDown = body(sc, `  backdrop.addEventListener('pointerdown', (e) => {`);
    expect(scDown).toContain(`tap = e.target === backdrop && (e.pointerType === 'touch' || e.pointerType === 'pen');`);
    expect(scDown).toContain('if (e.target === backdrop && !tap) close();');
    expect(body(sc, `  backdrop.addEventListener('click', (e) => {`)).toContain('if (tap && e.target === backdrop) close();');
    expect(sc).not.toMatch(/h\('(?:input|textarea|select)'|contenteditable/);
    // 5 패널 가르개: 누름은 끌기 시작뿐 — 크기는 pointermove·click
    const rz = body(app, `    el.addEventListener('pointerdown', (e) => {`);
    expect(rz).toContain(`el.classList.add('dragging');`);
    expect(rz).not.toMatch(/moveTo\(|stepPanelSize\(|storeLayout\(/);
    expect(body(app, `    el.addEventListener('pointermove', (e) => {`)).toContain('moveTo(e.clientX, e.clientY);');
    expect(body(app, `    el.addEventListener('click', (e) => {`)).toContain('this.stepPanelSize();');
    // 4 3D 보기 바탕: 큐브 누름은 자리 기록뿐(되돌리기는 3화소 안 뗌), 가운데 두 번째 누름의 시야각 되돌리기는 보기 기록에 들어 이전 보기로(③)
    const host = body(app, `v.host.addEventListener(\n      'pointerdown',`);
    expect(host).toMatch(/cubeDown = e\.button === 0 \? \{ x: e\.clientX, y: e\.clientY \} : null;\s*if \(cubeDown\) this\.stopSlideshow\(\);\s*return;/);
    expect(host.match(/this\.viewTouched\(false\);/g)).toHaveLength(1);
    // 510차: 끌지 않은 뗌은 코어가 표준 뷰로 옮기는 자리(cubePicks)일 때만 되돌림 — 빈 자리 누름은 보기도 깃발도 그대로
    const cubeUp = body(app, `v.host.addEventListener(\n      'pointerup',`);
    expect(cubeUp).toContain('if (drag) this.viewTouched(true);');
    expect(cubeUp).toContain('else if ((!touch || v.viewCubeExpanded) && sceneCamera!.cubePicks(v, e.clientX - r.left, e.clientY - r.top, touch)) this.viewTouched(false);');
    expect(app).toContain('v.onCameraChange((c) => this.onCamera(c));');
    expect(body(app, '  private onCamera(c: CameraState): void {')).toContain('this.history.observe(c, performance.now(), this.sceneFit);');
    // 1·10 방향 잠금: 손가락·펜만 누름에서(마우스는 click), 다시 누르면 풂(③), 줄은 그 탭의 click까지 남김(141차 — 밑 칸 click 없음)
    const lockBtn = body(app, `    measureLock.addEventListener('pointerdown', (e) => {`);
    expect(lockBtn).toContain(`if (e.pointerType === 'mouse') return;`);
    expect(lockBtn).toContain('this.toggleMeasureLock();');
    expect(body(app, '  private toggleMeasureLock(): void {')).toContain('if (t.inferenceLock) t.setInferenceLock(false);');
    const lockMenu = body(measure, `    m.addEventListener('pointerdown', (e) => {`);
    expect(lockMenu).toContain(`if (e.pointerType === 'mouse') return;`);
    expect(lockMenu).toContain('this.lockTap = setTimeout(release, 1000);');
    expect(lockMenu).toContain('pick(b);');
    // 2 3D 보기 캔버스: 장면 재생 멈춤은 ▶로 다시(③)
    expect(body(app, `    cv.addEventListener('pointerdown', (e) => {`)).toContain('this.stopSlideshow();');
    expect(body(app, '  toggleSlideshow(): void {')).toContain('else this.startSlideshow();');
    // 6 조이스틱: 누른 채 — 떼기·취소·붙잡기 잃음에 멈춤(④)
    const stick = read('app/joystick.ts');
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) expect(stick).toContain(`this.el.addEventListener('${ev}', end);`);
    expect(body(stick, '  release(): void {')).toContain('this.onInput({ forward: 0, right: 0 });');
    // 7 바깥 누르기 닫기: 부르는 곳은 앱 메뉴·겹친 것 목록 둘이고, 닫는 함수는 값을 버리거나 일을 실행하지 않는다
    const calls: string[] = [];
    for (const f of ['app/app.ts', 'app/picklist.ts', 'app/kbd.ts']) for (const m of read(f).matchAll(/closeOutside\(\[[^\n]*/g)) calls.push(`${f}: ${m[0]}`);
    // 290차: 셋째 인자는 뒤로 버튼·뒤로 몸짓(Esc와 같은 길 — 닫고 초점만, 일을 실행하지 않음 — 357차: menuBack)
    expect(calls).toEqual(['app/app.ts: closeOutside([menu, btn], () => this.closeMenu(), () => this.menuBack());', 'app/picklist.ts: closeOutside([menu], () => this.close(), () => this.dismiss());']);
    expect(body(app, '  private menuBack(): void {')).not.toMatch(/\.run\(|\.value\b|choose\(|clear\(/);
    const closeMenu = body(app, '  private closeMenu(): void {');
    expect(closeMenu).toContain('this.menu.remove();');
    expect(closeMenu).not.toMatch(/\.run\(|\.value\b|choose\(|clear\(/);
    const closeList = body(pick, '  close(): void {');
    expect(closeList).toContain('this.host.preview?.(this.doc()?.selection ?? null);');
    expect(closeList).not.toMatch(/choose\(|\.value\b/);
  });
});
