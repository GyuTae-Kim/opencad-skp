// @vitest-environment jsdom
/**
 * SKP STL 변환 쪽 화면(src/convert/page.ts·tool.ts·queue.ts)을 쪽 HTML(skp-stl-converter/index.html)의 정적 틀에 붙여 가짜 변환기로 돌린다(STEP 변환 쪽 꼴):
 * 파일 넣기(고르기·끌어 놓기)·차례·결과 줄(삼각형 수·단위 mm·모형 단위·크기)·내려받기·「모두 ZIP으로 받기」·형식 바꿔 다시 변환·목록 비우기(돌던 해석 멈춤)·
 * 다 돌면 워커 놓기·크기로 거르지 않음(527차 — 아주 큰 파일도 변환기에 넘김)·워커 알림(파일 글이 섞인 글 — 화면 언어를 바꾸면 다시 넣는다)·변환 조각을 받지 못함(다음 파일에서 다시 받음)·큰 파일 안내.
 * 525차: 해석기 경고 줄(앱 열기 정보 탭 경고 칸과 같은 글)은 결과 줄 아래 알림 뒤에 줄마다 하나.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileText, mix } from '../../src/app/filetext';
import { warningParts } from '../../src/app/warntext';
import { formatBytes } from '../../src/app/format';
import { lazyWork, type MeshWork, mountStlConverter } from '../../src/convert/page';
import { BENT_NOTE, BIG_FILE_BYTES, hiddenNote, LOAD_FAILED_HINT, MeshRefused, type MeshFile, type MeshTarget, NO_FACES, noFacesFailure, noticeFailure, outputName } from '../../src/convert/rules';

const ROOT = join(__dirname, '../..');
const BODY = /<body>([\s\S]*)<\/body>/.exec(readFileSync(join(ROOT, 'skp-stl-converter/index.html'), 'utf8'))![1]!.replace(/<script\b[\s\S]*?<\/script>/g, '');

/** 이름과 크기만 가진 파일 꼴(변환기는 가짜 — 바이트를 읽지 않는다) */
const fileOf = (name: string, size = 1000): File => ({ name, size, type: '' }) as unknown as File;
/** 결과 Blob 꼴(크기·바이트) */
const blobOf = (size: number): Blob => ({ size, type: 'model/stl', arrayBuffer: async () => new Uint8Array(size).buffer }) as unknown as Blob;

/** 가짜 변환기: 이름이 empty로 시작하면 보이는 면 없음, old면 옛 판 알림, part면 일부만 읽음 알림, hold면 끝나지 않음 */
class FakeWork implements MeshWork {
  calls: [string, MeshTarget][] = [];
  cancels = 0;
  releases = 0;
  async make(file: File, t: MeshTarget, progress: (f: number) => void): Promise<MeshFile> {
    this.calls.push([file.name, t]);
    progress(0.5);
    if (file.name.startsWith('empty')) throw new MeshRefused(noFacesFailure());
    if (file.name.startsWith('old')) throw new MeshRefused(noticeFailure({ title: ['아직 읽지 못하는 판입니다: SketchUp 2 (2.0.0)'], text: mix`"${fileText(file.name)}" 파일은 SketchUp 3보다 옛 형식으로 저장되어 있습니다.` }, 'unsupported'));
    if (file.name.startsWith('hold')) return new Promise<MeshFile>(() => {});
    const out: MeshFile = { blob: blobOf(1234), name: outputName(file.name, t.format), triangles: 1234, meshes: 2, modelUnit: t.format === 'obj' ? 'inch' : 'cm' };
    if (file.name.startsWith('part')) out.notice = { title: mix`"${fileText(file.name)}" 파일의 일부만 보입니다`, text: ['파일이 잘렸거나 깨진 곳이 있어 읽을 수 있는 부분만 그렸습니다. '] };
    // 525차: 해석기 경고 줄(워커가 정보 탭과 같은 warningParts 꼴로 보낸다 — 끝의 꾸러미 항목 이름은 파일 글)
    if (file.name.includes('warn')) out.warnings = [warningParts('정의를 찾지 못한 인스턴스 1개를 건너뛰었습니다'), warningParts('재질 파일을 읽지 못했습니다: materials/목재/material.xml')];
    // 547차: 숨겨 두어 넣지 않은 것
    if (file.name.startsWith('hid')) out.note = hiddenNote(1234);
    // 558차: GLB의 원근 무늬
    if (file.name.startsWith('hid') && t.format === 'glb') out.bent = BENT_NOTE;
    return out;
  }
  cancel(): void {
    this.cancels++;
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
  const rows = () => [...root.querySelectorAll('.cv-file')].map((li) => [li.querySelector('.cv-file-name')!.textContent, li.querySelector('.cv-file-meta')!.textContent, li.querySelector('.cv-file-state')!.textContent, li.querySelector('.cv-file-action')!.textContent, li.querySelector('.cv-file-extra')!.textContent]);
  return { root, page, $, add, rows, status: () => $('#cv-status').textContent };
}

const saved: string[] = [];
const blobs: Blob[] = [];
const U = URL as unknown as { createObjectURL?: (b: Blob) => string; revokeObjectURL?: (u: string) => void };
const before = { create: U.createObjectURL, revoke: U.revokeObjectURL };
beforeAll(() => {
  U.createObjectURL = (b: Blob) => (blobs.push(b), `blob:x/${blobs.length}`);
  U.revokeObjectURL = () => {};
});
afterAll(() => {
  U.createObjectURL = before.create;
  U.revokeObjectURL = before.revoke;
});
afterEach(() => {
  vi.restoreAllMocks();
  saved.length = 0;
  blobs.length = 0;
});
/** 단추 누르기(가로챈 click 메서드를 거치지 않게 사건으로) */
const press = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
/** 내려받기 링크의 click을 가로채 저장 이름을 모은다(jsdom은 내려받지 않는다) */
const catchSaves = () =>
  vi.spyOn(HTMLElement.prototype, 'click').mockImplementation(function (this: HTMLElement) {
    if (this instanceof HTMLAnchorElement) saved.push(this.download);
  });

describe('SKP STL 변환 쪽 화면', () => {
  it('파일 둘: 차례로 변환해 줄마다 「삼각형 · 단위 mm · 모형 단위 · 크기」·완료·내려받기, 다 돌면 알리고 워커를 놓는다', async () => {
    const work = new FakeWork();
    const t = mount(work);
    expect(t.$<HTMLButtonElement>('#cv-pick').disabled).toBe(false);
    expect(t.$<HTMLElement>('#cv-results').hidden).toBe(true);
    t.add(fileOf('a.skp'), fileOf('b.SKP'));
    expect(t.status()).toBe('파일 2개를 변환합니다.');
    expect(t.$<HTMLElement>('#cv-results').hidden).toBe(false);
    expect(t.$('#cv-results-title').textContent).toBe('STL로 변환');
    await until(() => work.releases === 1, '다 돎');
    expect(work.calls).toEqual([
      ['a.skp', { format: 'stl' }],
      ['b.SKP', { format: 'stl' }],
    ]);
    expect(t.rows()).toEqual([
      ['a.skp', `삼각형 1,234 · 단위 mm · 모형 단위 cm · ${formatBytes(1234)}`, '완료', '내려받기', ''],
      ['b.SKP', `삼각형 1,234 · 단위 mm · 모형 단위 cm · ${formatBytes(1234)}`, '완료', '내려받기', ''],
    ]);
    expect(t.status()).toBe('파일 2개를 모두 변환했습니다.');
    expect(t.$<HTMLButtonElement>('#cv-zip').disabled).toBe(false);
    // 내려받기: 저장 이름은 .stl, 숨은 링크는 붙였다 뗀다
    catchSaves();
    press(t.root.querySelector('.cv-file-action button')!);
    expect(saved).toEqual(['a.stl']);
    expect(document.querySelectorAll('a[download]').length).toBe(0);
    t.page.dispose();
  });

  it('「모두 ZIP으로 받기」: 형식 이름의 ZIP 하나(ZIP 쓰기 조각은 누를 때 받는다), 만드는 동안·뒤 상태 글', async () => {
    const work = new FakeWork();
    const t = mount(work);
    t.add(fileOf('a.skp'), fileOf('a.skp'));
    await until(() => work.releases === 1, '다 돎');
    catchSaves();
    press(t.$('#cv-zip'));
    expect(t.status()).toBe('ZIP 파일을 만드는 중…');
    await until(() => saved.length === 1, 'ZIP 저장');
    expect(saved).toEqual(['SKP-STL.zip']);
    expect(blobs.at(-1)!.type).toBe('application/zip');
    expect(t.status()).toBe('ZIP 파일을 만들었습니다.');
    t.page.dispose();
  });

  it('형식을 바꾸면 「이 설정으로 다시 변환」이 보이고, 누르면 돌던 해석을 멈추고 목록 전체를 새 형식으로', async () => {
    const work = new FakeWork();
    const t = mount(work);
    t.add(fileOf('a.skp'));
    await until(() => work.releases === 1, '다 돎');
    const box = t.$<HTMLElement>('#cv-rerun-box');
    expect(box.hidden).toBe(true);
    const obj = t.$<HTMLInputElement>('input[name="format"][value="obj"]');
    obj.checked = true;
    obj.dispatchEvent(new Event('change'));
    expect(box.hidden).toBe(false);
    t.$<HTMLButtonElement>('#cv-rerun').click();
    expect(work.cancels).toBe(1);
    expect(document.activeElement).toBe(t.$('#cv-change'));
    expect(t.$('#cv-results-title').textContent).toBe('OBJ로 변환');
    await until(() => work.releases === 2, '다시 다 돎');
    expect(work.calls.at(-1)).toEqual(['a.skp', { format: 'obj' }]);
    expect(t.rows()[0]![1]).toBe(`삼각형 1,234 · 단위 mm · 모형 단위 in · ${formatBytes(1234)}`);
    expect(box.hidden).toBe(true);
    // 「설정 바꾸기」는 고른 형식 단추로 초점
    t.$<HTMLButtonElement>('#cv-change').click();
    expect(document.activeElement).toBe(obj);
    t.page.dispose();
  });

  it('558차: GLB를 고르면 제목·단위 m·원근 무늬 알림(숨긴 것 알림 앞)', async () => {
    const work = new FakeWork();
    const t = mount(work);
    const glb = t.$<HTMLInputElement>('input[name="format"][value="glb"]');
    glb.checked = true;
    glb.dispatchEvent(new Event('change'));
    t.add(fileOf('hid.skp'));
    await until(() => work.releases === 1, '다 돎');
    expect([work.calls, t.$('#cv-results-title').textContent]).toEqual([[['hid.skp', { format: 'glb' }]], 'GLB로 변환']);
    expect(t.rows()[0]![1]).toBe(`삼각형 1,234 · 단위 m · 모형 단위 cm · ${formatBytes(1234)}`);
    expect([...document.querySelectorAll('.cv-file-note')].map((p) => p.textContent)).toEqual([BENT_NOTE, hiddenNote(1234)]);
    t.page.dispose();
  });

  it('560차: 「모서리 선 넣기」는 GLB를 고른 때만 보이고, 켜면 변환기에 넘어간다. 목록이 있을 때 켜고 끄면 「다시 변환」이 보인다', async () => {
    const work = new FakeWork();
    const t = mount(work);
    const pick = (v: string): void => t.$<HTMLInputElement>(`input[name="format"][value="${v}"]`).click();
    const box = t.$<HTMLElement>('#cv-edges');
    const edges = t.$<HTMLInputElement>('input[name="edges"]');
    const again = t.$<HTMLElement>('#cv-rerun-box');
    expect([box.hidden, edges.checked]).toEqual([true, false]);
    pick('glb');
    expect(box.hidden).toBe(false);
    edges.click();
    t.add(fileOf('a.skp'));
    await until(() => work.releases === 1, '다 돎');
    expect([work.calls, again.hidden]).toEqual([[['a.skp', { format: 'glb', edges: true }]], true]);
    edges.click();
    expect(again.hidden).toBe(false);
    t.$<HTMLButtonElement>('#cv-rerun').click();
    await until(() => work.releases === 2, '다시 다 돎');
    expect(work.calls[1]).toEqual(['a.skp', { format: 'glb' }]);
    // STL로 바꾸면 칸이 숨고, 켜 둔 것도 넘기지 않는다
    edges.click();
    pick('stl');
    expect(box.hidden).toBe(true);
    t.$<HTMLButtonElement>('#cv-rerun').click();
    await until(() => work.releases === 3, 'STL로 다 돎');
    expect(work.calls[2]).toEqual(['a.skp', { format: 'stl' }]);
    t.page.dispose();
  });

  it('실패: 옛 판은 워커 알림 그대로(파일 이름은 번역 밖 마디), 보이는 면이 없으면 「바꿀 면이 없습니다」 — 상태 글은 나눠 센다. 527차: 1.5 GiB 넘는 파일도 크기로 거절하지 않고 변환기에 넘긴다(전에는 「파일이 너무 큽니다」)', async () => {
    const work = new FakeWork();
    const t = mount(work);
    t.add(fileOf('huge.skp', 1536 * 1024 * 1024 + 1), fileOf('old.skp'), fileOf('empty.skp'), fileOf('ok.skp'));
    await until(() => work.releases === 1, '다 돎');
    expect(work.calls.map(([n]) => n)).toEqual(['huge.skp', 'old.skp', 'empty.skp', 'ok.skp']);
    const [huge, old, empty, ok] = t.rows();
    expect(huge!.slice(2)).toEqual(['완료', '내려받기', '']);
    expect(old!.slice(2)).toEqual(['변환하지 못함', '', '아직 읽지 못하는 판입니다: SketchUp 2 (2.0.0)"old.skp" 파일은 SketchUp 3보다 옛 형식으로 저장되어 있습니다.']);
    // 섞은 글 칸은 번역층이 건너뛰고(data-i18n-skip) 파일 이름은 translate="no" 마디
    const lines = [...t.root.querySelectorAll('.cv-file')][1]!.querySelectorAll('.cv-file-extra p');
    expect([...lines].map((p) => p.hasAttribute('data-i18n-skip'))).toEqual([true, true]);
    expect(lines[1]!.querySelector('[translate="no"]')!.textContent).toBe('old.skp');
    expect(empty![2]).toBe('변환하지 못함');
    expect(empty![4]!.startsWith(NO_FACES)).toBe(true);
    expect(ok![2]).toBe('완료');
    expect(t.status()).toBe('파일 4개 가운데 2개를 변환했고 2개는 변환하지 못했습니다.');
    t.page.dispose();
  });

  it('일부만 읽은 파일: 결과는 만들고 줄 아래에 앱 열기 경고와 같은 글, 화면 언어를 바꾸면(languagechange) 그 칸을 다시 넣는다', async () => {
    const work = new FakeWork();
    const t = mount(work);
    t.add(fileOf('part.skp'));
    await until(() => work.releases === 1, '다 돎');
    const [row] = t.rows();
    expect(row!.slice(2)).toEqual(['완료', '내려받기', '"part.skp" 파일의 일부만 보입니다파일이 잘렸거나 깨진 곳이 있어 읽을 수 있는 부분만 그렸습니다. ']);
    const warn = t.root.querySelector('.cv-file-warn')!;
    const node = warn.firstChild;
    t.root.dispatchEvent(new CustomEvent('languagechange', { detail: 'ko' }));
    expect(warn.firstChild).not.toBe(node);
    expect(warn.textContent).toBe('"part.skp" 파일의 일부만 보입니다');
    t.page.dispose();
  });

  it('547차: 숨겨 두어 넣지 않은 삼각형 수는 결과 줄 아래 맨 끝에(경고 뒤) — 번역층이 옮기는 글이고, 빠진 것이 없으면 줄이 없다', async () => {
    const work = new FakeWork();
    const t = mount(work);
    t.add(fileOf('hidwarn.skp'), fileOf('hid.skp'), fileOf('a.skp'));
    await until(() => work.releases === 1, '다 돎');
    const extra = [...t.root.querySelectorAll('.cv-file-extra')].map((x) => [...x.children].map((p) => [p.className, p.textContent, p.hasAttribute('data-i18n-skip')]));
    const note = ['cv-file-note', '숨긴 태그·숨긴 개체·숨긴 형상의 삼각형 1,234개는 넣지 않았습니다.', false];
    expect([extra[0]!.length, extra[0]!.at(-1), extra[1], extra[2]]).toEqual([3, note, [note], []]);
    t.page.dispose();
  });

  it('525차: 해석기 경고 줄은 결과 줄 아래 알림 뒤에 줄마다 하나(자르지 않음, 꾸러미 항목 이름은 번역 밖 마디), 화면 언어를 바꾸면 다시 넣는다 — 경고 없는 줄은 그대로', async () => {
    const work = new FakeWork();
    const t = mount(work);
    t.add(fileOf('partwarn.skp'), fileOf('warn.skp'), fileOf('a.skp'));
    await until(() => work.releases === 1, '다 돎');
    const extra = [...t.root.querySelectorAll('.cv-file-extra')].map((x) => [...x.children].map((p) => [p.className, p.textContent]));
    expect(extra).toEqual([
      [
        ['cv-file-warn', '"partwarn.skp" 파일의 일부만 보입니다'],
        ['cv-file-hint', '파일이 잘렸거나 깨진 곳이 있어 읽을 수 있는 부분만 그렸습니다. '],
        ['cv-file-note', '정의를 찾지 못한 인스턴스 1개를 건너뛰었습니다'],
        ['cv-file-note', '재질 파일을 읽지 못했습니다: materials/목재/material.xml'],
      ],
      [
        ['cv-file-note', '정의를 찾지 못한 인스턴스 1개를 건너뛰었습니다'],
        ['cv-file-note', '재질 파일을 읽지 못했습니다: materials/목재/material.xml'],
      ],
      [],
    ]);
    expect(t.rows().map((r) => r[2])).toEqual(['완료', '완료', '완료']);
    const notes = [...t.root.querySelectorAll<HTMLElement>('.cv-file-note')];
    expect(notes.every((p) => p.hasAttribute('data-i18n-skip'))).toBe(true);
    expect([...notes[1]!.querySelectorAll('[translate="no"]')].map((x) => x.textContent)).toEqual(['materials/목재/material.xml']);
    const node = notes[0]!.firstChild;
    t.root.dispatchEvent(new CustomEvent('languagechange', { detail: 'ko' }));
    expect(notes[0]!.firstChild).not.toBe(node);
    expect(notes[0]!.textContent).toBe('정의를 찾지 못한 인스턴스 1개를 건너뛰었습니다');
    t.page.dispose();
  });

  it('목록 비우기: 돌던 해석을 멈추고 목록을 숨기며 초점은 파일 고르기로, 큰 파일은 도는 동안 미리 알린다', async () => {
    const work = new FakeWork();
    const t = mount(work);
    t.add(fileOf('hold.skp', BIG_FILE_BYTES + 1));
    await until(() => work.calls.length === 1, '변환 시작');
    expect(t.rows()[0]!.slice(2)).toEqual(['변환하는 중…', '', `큰 파일(${formatBytes(BIG_FILE_BYTES + 1)})이라 변환하는 데 시간이 걸리고 메모리를 많이 씁니다. 쓰지 않는 다른 앱을 닫아 두면 좋습니다.`]);
    expect(t.root.querySelector('progress')!.getAttribute('aria-labelledby')).toBe(t.root.querySelector('.cv-file-name')!.id);
    t.$<HTMLButtonElement>('#cv-clear').click();
    expect([work.cancels, t.$<HTMLElement>('#cv-results').hidden, t.rows().length, t.status()]).toEqual([1, true, 0, '목록을 비웠습니다.']);
    expect(document.activeElement).toBe(t.$('#cv-pick'));
    t.page.dispose();
  });

  it('끌어 놓기: 쪽 어디에 놓아도 받고 칸을 강조했다 푼다', async () => {
    const work = new FakeWork();
    const t = mount(work);
    const drag = (type: string, files: File[] = []) => {
      const ev = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(ev, 'dataTransfer', { value: { types: ['Files'], files, dropEffect: 'none' } });
      document.body.dispatchEvent(ev);
      return ev;
    };
    expect(drag('dragenter').defaultPrevented).toBe(true);
    expect(t.$('#cv-drop').classList.contains('drag')).toBe(true);
    expect(drag('drop', [fileOf('d.skp')]).defaultPrevented).toBe(true);
    expect(t.$('#cv-drop').classList.contains('drag')).toBe(false);
    await until(() => work.releases === 1, '다 돎');
    expect(work.calls.map(([n]) => n)).toEqual(['d.skp']);
    t.page.dispose();
  });

  it('변환 조각을 받지 못하면 그 파일은 앱 열기 제목 + 「변환 기능을 받지 못했습니다…」, 다음 파일에서 다시 받는다 — 받기 전 멈추기·놓기는 할 일 없음', async () => {
    const work = new FakeWork();
    let loads = 0;
    const lazy = lazyWork(async () => {
      if (++loads === 1) throw new TypeError('Failed to fetch dynamically imported module');
      return work;
    });
    lazy.cancel();
    lazy.release();
    const t = mount(lazy);
    t.add(fileOf('a.skp'));
    await until(() => t.rows()[0]?.[2] === '변환하지 못함', '첫 파일 실패');
    expect(t.rows()[0]![4]).toBe(`"a.skp" 파일을 열지 못했습니다${LOAD_FAILED_HINT}`);
    t.add(fileOf('b.skp'));
    await until(() => work.releases === 1, '둘째 다 돎');
    expect([loads, t.rows()[1]![2]]).toEqual([2, '완료']);
    t.page.dispose();
  });
});
