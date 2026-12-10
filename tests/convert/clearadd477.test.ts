// @vitest-environment jsdom
/**
 * 477차(STEP 487차 꼴): 변환 쪽 「목록 비우기」 바로 뒤에 넣은 파일의 상태 글(src/convert/tool.ts addFiles — 「더 넣었습니다」 판단)과 비운 뒤
 * 늦게 끝난 앞 파일(src/convert/queue.ts 차례 번호 round)을 진짜 쪽 모듈(mountStlConverter·lazyWork)과 가짜 변환기로 센다. 앞 파일이 멈춘 단계마다 따로 —
 *  - 해석 단계: 변환기의 cancel이 기다리는 해석을 곧바로 거절하면 차례가 다음 사용자 동작 전에 풀린다 / 거절하지 않으면 앞 해석이 끝날 때까지 돈다
 *  - 변환기 조각을 받는 중(page.ts lazyWork — 첫 파일): 받은 변환기가 없어 cancel이 닿지 않는다 → 조각 받기가 끝날 때까지 차례가 돈다
 * (SKP 차례는 바이트를 읽지 않고 거르기가 동기라 STEP의 「읽기 전 거르기·바이트 읽기」 단계는 없다.) 비우기와 넣기는 사용자 동작 둘이라 사이에 매크로태스크 하나를 둔다.
 * 지킬 것: 빈 목록에 넣은 파일은 「파일 N개를 변환합니다.」(「더 넣었습니다」는 돌고 있는 목록에 더할 때만 — 대조), 늦게 끝난 앞 파일의
 * 결과·실패·진행은 새 목록 줄·상태·경고 칸에 섞이지 않는다(차례 번호가 버린다 — 가드).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lazyWork, type MeshWork, mountStlConverter } from '../../src/convert/page';
import { type MeshFile, type MeshTarget, outputName } from '../../src/convert/rules';

const ROOT = join(__dirname, '../..');
const BODY = /<body>([\s\S]*)<\/body>/.exec(readFileSync(join(ROOT, 'skp-stl-converter/index.html'), 'utf8'))![1]!.replace(/<script\b[\s\S]*?<\/script>/g, '');

/** 이름과 크기만 가진 파일 꼴(변환기는 가짜 — 바이트를 읽지 않는다) */
const fileOf = (name: string): File => ({ name, size: 1000, type: '' }) as unknown as File;
const blobOf = (size: number): Blob => ({ size, type: 'model/stl', arrayBuffer: async () => new Uint8Array(size).buffer }) as unknown as Blob;
const meshOf = (name: string, t: MeshTarget): MeshFile => ({ blob: blobOf(1234), name: outputName(name, t.format), triangles: 1234, meshes: 2, modelUnit: 'cm' });

/**
 * 가짜 변환기: 이름이 hold로 시작하면 late()까지 끝나지 않는다. reach가 참이면 cancel이 기다리는 해석을 곧바로 거절하고,
 * 거짓이면 닿지 않는다(앞 파일 해석은 끝까지 돈다)
 */
class FakeWork implements MeshWork {
  calls: string[] = [];
  releases = 0;
  private held: { done: (r: MeshFile) => void; fail: (e: unknown) => void; progress: (f: number) => void; mesh: MeshFile }[] = [];
  constructor(private readonly reach: boolean) {}
  async make(file: File, t: MeshTarget, progress: (f: number) => void): Promise<MeshFile> {
    this.calls.push(file.name);
    progress(0.5);
    if (!file.name.startsWith('hold')) return meshOf(file.name, t);
    return new Promise<MeshFile>((done, fail) => this.held.push({ done, fail, progress, mesh: meshOf(file.name, t) }));
  }
  /** 붙잡은 해석이 늦게 끝남 — 진행을 한 번 알리고 결과(ok) 또는 실패로 */
  late(ok: boolean): void {
    for (const h of this.held.splice(0)) {
      h.progress(0.9);
      if (ok) h.done(h.mesh);
      else h.fail(new Error('늦은 실패'));
    }
  }
  cancel(): void {
    if (this.reach) for (const h of this.held.splice(0)) h.fail(new Error('멈춤'));
  }
  release(): void {
    this.releases++;
  }
}

const until = async (ok: () => boolean, what: string) => {
  const end = Date.now() + 5_000;
  while (!ok() && Date.now() < end) await new Promise((r) => setTimeout(r, 2));
  if (!ok()) throw new Error(`기다림 끝: ${what}`);
};
/** 사용자 동작 둘 사이(앞 동작의 마이크로태스크가 다 돈 뒤) */
const nextTask = () => new Promise((r) => setTimeout(r, 0));

const U = URL as unknown as { createObjectURL?: (b: Blob) => string; revokeObjectURL?: (u: string) => void };
const before = { create: U.createObjectURL, revoke: U.revokeObjectURL };
beforeAll(() => {
  U.createObjectURL = () => 'blob:x/1';
  U.revokeObjectURL = () => {};
});
afterAll(() => {
  U.createObjectURL = before.create;
  U.revokeObjectURL = before.revoke;
});

function mount(work: MeshWork) {
  document.body.innerHTML = BODY;
  const root = document.getElementById('app')!;
  const page = mountStlConverter(root, work);
  const $ = <E extends Element>(s: string) => root.querySelector<E>(s)!;
  const add = (...files: File[]) => {
    const input = $<HTMLInputElement>('#cv-input');
    Object.defineProperty(input, 'files', { configurable: true, value: files });
    input.dispatchEvent(new Event('change'));
  };
  const status = () => $('#cv-status').textContent;
  const rows = () => [...root.querySelectorAll('.cv-file-name')].map((e) => e.textContent);
  return { root, page, $, add, status, rows, clear: () => $<HTMLButtonElement>('#cv-clear').click() };
}

/** parse — 해석 단계(hold.skp), load — 진짜 lazyWork가 변환기 조각을 받는 중(a.skp — 받기를 finish()까지 붙잡음) */
type Hold = 'parse' | 'load';

/**
 * 앞 파일을 넣어 그 단계에서 멈출 때까지. finish()는 붙잡은 것을 푼다 — loadFails면 첫 조각 받기가 실패로(MakerGone), 아니면 늦은 해석이 결과로
 * (loadFails면 늦은 해석도 실패로)
 */
async function startHeld(hold: Hold, reach: boolean, loadFails = false) {
  const inner = new FakeWork(reach);
  let open!: () => void;
  const gate = new Promise<void>((r) => (open = r));
  let loads = 0;
  const work: MeshWork =
    hold === 'load'
      ? lazyWork(async () => {
          loads++;
          await gate;
          if (loadFails && loads === 1) throw new Error('조각 받기 실패');
          return inner;
        })
      : inner;
  const t = mount(work);
  t.add(fileOf(hold === 'load' ? 'a.skp' : 'hold.skp'));
  await until(() => (hold === 'load' ? loads === 1 : inner.calls.length === 1), `앞 파일이 ${hold} 단계에서 멈춤`);
  const finish = () => {
    open();
    inner.late(!loadFails);
  };
  return { t, inner, finish };
}

/** 앞 파일이 멈춘 단계 · cancel이 닿는지 → 비운 뒤 다음 동작으로 넣은 파일 하나(빈 목록 — 「변환합니다」) */
const STATUS: [what: string, hold: Hold, reach: boolean][] = [
  ['해석 단계(cancel이 기다리는 해석을 곧바로 끊음)', 'parse', true],
  ['해석 단계(cancel이 해석을 끊지 못함 — 앞 해석이 끝까지 돎)', 'parse', false],
  ['변환기 조각을 받는 중(진짜 lazyWork — 받은 변환기가 없어 cancel이 닿지 않음)', 'load', true],
];

/** 비운 뒤 늦게 끝난 앞 파일 → 새 목록(b.skp 하나)에 섞이지 않음 · 가짜 변환기를 부른 차례 */
const LATE: [what: string, hold: Hold, loadFails: boolean, calls: string[]][] = [
  ['해석 결과가 늦게 옴(cancel이 닿지 않은 꼴)', 'parse', false, ['hold.skp', 'b.skp']],
  ['해석 실패가 늦게 옴(cancel이 닿지 않은 꼴)', 'parse', true, ['hold.skp', 'b.skp']],
  ['변환기 조각 받기가 늦게 끝남(앞 파일은 받은 변환기로 돎)', 'load', false, ['a.skp', 'b.skp']],
  ['변환기 조각을 받지 못함이 늦게 옴(새 파일은 다시 받음)', 'load', true, ['b.skp']],
];

describe('477차 변환 쪽 「목록 비우기」 바로 뒤 넣기 — 상태 글', () => {
  it.each(STATUS)('%s에서 비움 → 다음 동작으로 파일 하나 넣기: 「파일 1개를 변환합니다.」(빈 목록에 「더」 0)', async (_what, hold, reach) => {
    const { t, finish } = await startHeld(hold, reach);
    t.clear();
    expect(t.status()).toBe('목록을 비웠습니다.');
    await nextTask();
    t.add(fileOf('b.skp'));
    expect(t.status()).toBe('파일 1개를 변환합니다.');
    expect(t.rows()).toEqual(['b.skp']);
    // 앞 파일을 풀어 새 목록이 끝까지 돈다
    finish();
    await until(() => t.status() === '파일 1개를 모두 변환했습니다.', '새 목록 끝');
    t.page.dispose();
  });

  it('대조: 비운 뒤 앞 파일이 다 멈춘 다음 넣기 — 「파일 1개를 변환합니다.」', async () => {
    const { t, inner, finish } = await startHeld('parse', false);
    t.clear();
    finish();
    await until(() => inner.releases === 1, '앞 차례 풀림');
    t.add(fileOf('b.skp'));
    expect(t.status()).toBe('파일 1개를 변환합니다.');
    await until(() => t.status() === '파일 1개를 모두 변환했습니다.', '새 목록 끝');
    t.page.dispose();
  });

  it('대조: 비우지 않고 도는 동안 더 넣기 — 「파일 1개를 더 넣었습니다.」(돌고 있는 목록)', async () => {
    const { t } = await startHeld('parse', true);
    t.add(fileOf('b.skp'));
    expect(t.status()).toBe('파일 1개를 더 넣었습니다.');
    expect(t.rows()).toEqual(['hold.skp', 'b.skp']);
    t.clear();
    t.page.dispose();
  });
});

describe('477차 변환 쪽 「목록 비우기」 뒤 늦게 끝난 앞 파일 — 새 목록에 섞이지 않음(가드)', () => {
  it.each(LATE)('%s: 새 목록 줄은 b.skp 하나·끝 알림은 새 수·경고 칸 빔', async (_what, hold, loadFails, calls) => {
    const { t, inner, finish } = await startHeld(hold, false, loadFails);
    t.clear();
    await nextTask();
    t.add(fileOf('b.skp'));
    finish();
    await until(() => inner.releases === 1, '새 목록 끝');
    expect(t.rows()).toEqual(['b.skp']);
    expect(t.root.querySelectorAll('.cv-file').length).toBe(1);
    expect(t.status()).toBe('파일 1개를 모두 변환했습니다.');
    expect(t.$('#cv-alert').textContent).toBe('');
    expect(inner.calls).toEqual(calls);
    t.page.dispose();
  });
});
