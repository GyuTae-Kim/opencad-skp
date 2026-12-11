/**
 * 486차: README 「옛 캐시 지우기를 늦출지」(사용자 결정 거리)를 근거로 풀었다 — web.dev 「The service worker lifecycle」(주소는 .runtime/r486/progress.md):
 * 새 워커는 옛 워커가 맡은 탭이 모두 닫힐 때까지 기다리고, skipWaiting은 옛 판으로 읽은 쪽을 새 워커가 맡게 해 깰 수 있으니(「If this might break things, don't use skipWaiting()」)
 * 고를 때만 부르며, 옛 캐시는 활성 때 지운다(「the ideal time to … clearing caches」). 이 앱(tools/sw-template.js)이 그 꼴인지를 표로 굳힌다(가드 — 앱 코드 0):
 * (가) 앞 판이 맡고 있으면 새 판은 설치만 하고 기다림 (나) 처음 설치는 바로 (다) 띠의 「새로 고침」(SKIP_WAITING)에만 skipWaiting
 * (라) 활성은 opencad-skp- 다른 판 캐시를 지운 뒤 claim(같은 출처 다른 앱 캐시는 그대로)
 * (마) 새 판 워커는 이 판 캐시만 본다 — 옛 캐시를 남겨도 옛 조각을 내지 않으므로 지우기를 늦추는 것은 풀이가 아니다
 *     (옛 탭이 옛 조각을 못 받으면 228·229차 안내 → 새로 고침, 띠 누름은 곧 다시 읽음 — 303차 swupdate303 시험).
 * 워커는 swupdate303 (ㄱ) 꼴로 가짜 self·caches·fetch·Request에서 돌린다(가짜 시계·기다림 0).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fillTemplate } from 'opencad-site-kit/pwa/sw-plugin';

const SCOPE = 'https://x.test/app/';
const TEMPLATE = readFileSync(resolve(__dirname, '../../tools/sw-template.js'), 'utf8');
/** 같은 출처 다른 앱의 캐시(지우면 안 됨) */
const OTHER = 'opencad-nc-0123456789abcdef';

type Stores = Map<string, Map<string, Response>>;
const keyOf = (r: unknown): string => (typeof r === 'string' ? new URL(r, SCOPE).href : (r as { url: string }).url);
const cacheOf = (v: string): string => `opencad-skp-${v.repeat(16)}`;

/** 판 v의 배포(주소 → 글): 쪽, 첫 화면 스크립트, 나눠 받는 조각 */
function deploy(v: string): Map<string, string> {
  return new Map([
    [SCOPE, `<!doctype html><title>${v}</title><script type="module" src="./assets/index-${v}.js"></script>`],
    [`${SCOPE}assets/index-${v}.js`, `entry ${v}`],
    [`${SCOPE}assets/measure-${v}.js`, `measure ${v}`],
  ]);
}

/** 판 v의 워커(tools/sw-template.js). log에 skipWaiting·claim·지운 캐시를 차례로 적는다 */
function worker(v: string, stores: Stores, active: boolean) {
  const files = deploy(v);
  const on = new Map<string, (e: unknown) => void>();
  const log: string[] = [];
  const fetchNet = async (r: unknown): Promise<Response> => {
    const body = files.get(keyOf(r));
    const res = body === undefined ? new Response('Not Found', { status: 404 }) : new Response(body);
    Object.defineProperty(res, 'type', { value: 'basic' });
    return res;
  };
  const caches = {
    open: async (n: string) => {
      let box = stores.get(n);
      if (!box) stores.set(n, (box = new Map()));
      const b = box;
      return {
        put: async (r: unknown, res: Response) => void b.set(keyOf(r), res),
        match: async (r: unknown) => b.get(keyOf(r))?.clone(),
        addAll: async (rs: unknown[]) => {
          for (const r of rs) b.set(keyOf(r), await fetchNet(r));
        },
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (n: string) => {
      log.push(`delete ${n}`);
      return stores.delete(n);
    },
  };
  class Req {
    readonly url: string;
    constructor(u: string) {
      this.url = new URL(u, SCOPE).href;
    }
  }
  const self = {
    location: { origin: 'https://x.test' },
    registration: { scope: SCOPE, active: active ? {} : null },
    clients: { claim: async () => void log.push('claim') },
    skipWaiting: async () => void log.push('skipWaiting'),
    addEventListener: (t: string, f: (e: unknown) => void) => void on.set(t, f),
  };
  const precache = ['./', `assets/index-${v}.js`, `assets/measure-${v}.js`];
  new Function('self', 'caches', 'fetch', 'indexedDB', 'Request', fillTemplate(TEMPLATE, { version: v.repeat(16), precache }))(self, caches, fetchNet, {}, Req);
  const life = async (type: 'install' | 'activate'): Promise<void> => {
    let p: Promise<unknown> = Promise.resolve();
    on.get(type)!({ waitUntil: (x: Promise<unknown>) => (p = x) });
    await p;
  };
  /** 조각 요청 하나의 상태(가로채지 않으면 null) */
  const fire = async (path: string): Promise<number | null> => {
    let p: Promise<Response> | undefined;
    on.get('fetch')!({ request: { url: SCOPE + path, method: 'GET', mode: 'no-cors', headers: new Headers() }, respondWith: (x: Promise<Response>) => (p = x) });
    return p ? (await p).status : null;
  };
  return { install: () => life('install'), activate: () => life('activate'), message: (data: unknown) => on.get('message')!({ data }), fire, log };
}

/** 판 A를 처음 설치·활성한 캐시 저장소(다른 앱 캐시 하나 함께) */
async function withA(): Promise<Stores> {
  const stores: Stores = new Map([[OTHER, new Map()]]);
  const a = worker('A', stores, false);
  await a.install();
  await a.activate();
  return stores;
}

/** [이름, 돌려 [본 것, 바라는 것]] */
const CASES: [string, () => Promise<[unknown, unknown]>][] = [
  [
    '(가) 앞 판이 맡고 있으면 새 판은 설치만 하고 기다린다(skipWaiting 0 — 옛 탭이 모두 닫히거나 사용자가 고를 때까지)',
    async () => {
      const b = worker('B', await withA(), true);
      await b.install();
      return [b.log, []];
    },
  ],
  [
    '(나) 처음 설치(앞 판 없음)는 바로 쓴다(skipWaiting 하나 — 깰 옛 탭이 없다)',
    async () => {
      const a = worker('A', new Map(), false);
      await a.install();
      return [a.log, ['skipWaiting']];
    },
  ],
  [
    '(다) 띠의 「새로 고침」(SKIP_WAITING)에만 skipWaiting — 다른 알림·빈 알림은 그대로 기다림',
    async () => {
      const b = worker('B', await withA(), true);
      await b.install();
      b.message({ type: 'OTHER' });
      b.message(null);
      const before = [...b.log];
      b.message({ type: 'SKIP_WAITING' });
      return [[before, b.log], [[], ['skipWaiting']]];
    },
  ],
  [
    '(라) 활성은 opencad-skp- 다른 판 캐시를 지운 뒤 claim — 같은 출처 다른 앱 캐시는 그대로, 판마다 쌓이지 않음',
    async () => {
      const stores = await withA();
      const b = worker('B', stores, true);
      await b.install();
      await b.activate();
      return [[b.log, [...stores.keys()].sort()], [[`delete ${cacheOf('A')}`, 'claim'], [OTHER, cacheOf('B')].sort()]];
    },
  ],
  [
    '(마) 새 판 워커는 이 판 캐시만 본다 — 옛 캐시가 남아 있어도(지우기를 늦춰도) 옛 조각은 네트워크로 가 새 배포에 없으면 404(이 판 조각은 캐시에서)',
    async () => {
      const stores = await withA();
      const b = worker('B', stores, true);
      await b.install();
      // 활성 전 — 옛 판 캐시가 그대로 있다
      const kept = stores.get(cacheOf('A'))?.has(`${SCOPE}assets/measure-A.js`) ?? false;
      return [[kept, await b.fire('assets/measure-A.js'), await b.fire('assets/measure-B.js')], [true, 404, 200]];
    },
  ],
];

describe('486차 서비스 워커 수명 — 옛 캐시 지우기는 활성 때(근거 web.dev 서비스 워커 수명 글)', () => {
  it.each(CASES)('%s', async (_name, run) => {
    const [got, want] = await run();
    expect(got).toEqual(want);
  });
});
