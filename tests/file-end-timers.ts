/**
 * 284차(CI — 공용 규칙 19번 들이기, NC 266차 꼴): 앱을 세운 jsdom 시험 파일이 끝나 환경을 닫은 뒤에 앱이 걸어 둔 Node 시계가 울려 `document is not defined`·
 * `window is not defined`를 던지면 Vitest는 시험이 모두 통과해도 실행을 실패시킨다(「Unhandled Errors」). NC는 265차 #310 병합 뒤 main 배포에서 드러났다 —
 * 배포는 한 러너에서 전체 시험을 돌려 파일 끝과 시계의 차례가 PR 조각(러너 세 대 — CI 18차)과 다르다. SKP main 배포는 지금까지 성공이지만
 * 무게표·조각이 바뀌어 파일 끝 차례가 달라지면 같은 꼴로 드러날 수 있어 미리 막는다.
 * vite.config.ts test.setupFiles로 모든 시험 파일 앞에서 읽힌다. jsdom 파일이면 그 파일이 건 setTimeout·setInterval을 적어 두고, 파일 끝(afterAll — 파일 자신의
 * 끝 고리들 뒤: vitest 4 sequence.hooks 기본 stack이라 먼저 단 이 고리가 맨 나중)에 남은 것을 모두 비우며, 그 뒤에 울리는 것(파일 끝 뒤에 늦게 건 것 포함)은 부르지 않는다.
 * 시험 안 시계 동작은 그대로(진짜 시계를 감쌀 뿐 — 가짜 시계·stubGlobal은 이 위에 얹혔다가 이것으로 돌아온다).
 * SKP의 공용 규칙 18번 꼴(시험 파일이 setTimeout·setInterval을 vi.spyOn으로 감싸 그 기록으로 파일 끝에 비움 — zoominput283 등 열넷)도 이 감싸기 위에 얹혔다가
 * mockRestore로 이것으로 돌아오고, 둘 다 같은 진짜 시계를 비워 겹쳐도 서로 깨지지 않는다. node 환경 파일은 건드리지 않는다. tests/app/file-end-timers284.test.ts가 이 꼴을 본다.
 */
import { afterAll } from 'vitest';

type SetTimer = (fn: unknown, ms?: number, ...args: unknown[]) => unknown;
type ClearTimer = (id?: unknown) => void;

/** 지금 시험 파일의 시계 기록(일꾼마다 하나 — 파일마다 다시 연다) */
export interface FileTimers {
  /** 이 파일이 아직 끝나지 않았는가(끝난 뒤에는 울려도 부르지 않는다) */
  open: boolean;
  /** 아직 울리지 않은(비우지 않은) 시계 */
  readonly pending: Set<unknown>;
  /** 진짜 시계 비우기 */
  readonly clear: ClearTimer;
}

const KEY = '__opencadFileTimers';
type Global = Record<string, unknown>;

/** 감싼 시계 기록(jsdom 파일에서만 있다) */
export function fileTimers(): FileTimers | undefined {
  return (globalThis as unknown as Global)[KEY] as FileTimers | undefined;
}

function install(): FileTimers {
  const g = globalThis as unknown as Global;
  const have = g[KEY] as FileTimers | undefined;
  if (have) return have;
  const setT = g.setTimeout as SetTimer;
  const setI = g.setInterval as SetTimer;
  const clearT = g.clearTimeout as ClearTimer;
  const clearI = g.clearInterval as ClearTimer;
  const s: FileTimers = { open: true, pending: new Set(), clear: (id) => clearT(id) };
  const wrap =
    (real: SetTimer, repeat: boolean): SetTimer =>
    (fn, ms, ...args) => {
      if (typeof fn !== 'function') return real(fn, ms, ...args);
      // 건 때 파일이 끝났으면(늦게 온 알림이 건 것) 울려도 부르지 않는다
      const live = s.open;
      const id = real(() => {
        if (!repeat) s.pending.delete(id);
        if (live && s.open) (fn as (...a: unknown[]) => unknown)(...args);
      }, ms);
      s.pending.add(id);
      return id;
    };
  const unwrap =
    (real: ClearTimer): ClearTimer =>
    (id) => {
      s.pending.delete(id);
      real(id);
    };
  g.setTimeout = wrap(setT, false);
  g.setInterval = wrap(setI, true);
  g.clearTimeout = unwrap(clearT);
  g.clearInterval = unwrap(clearI);
  g[KEY] = s;
  return s;
}

if (typeof document !== 'undefined') {
  const s = install();
  s.open = true;
  afterAll(() => {
    s.open = false;
    for (const id of s.pending) s.clear(id);
    s.pending.clear();
  });
}
