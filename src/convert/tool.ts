/**
 * SKP STL 변환 쪽 화면의 몸(STEP 앱 도구 쪽 convert/tool.ts와 같은 꼴): 쪽 HTML의 정적 틀(설정 고르기·끌어 놓기·결과 칸)에 붙어 결과 목록과 상태 글만 만든다.
 * 제목·안내·자주 묻는 질문은 HTML에 그대로 있다(검색에 잡히게 — 스크립트로 그리지 않는다). 설정·결과 줄의 요약은 ToolSpec이 준다.
 *
 * - 설정 고르기: 목록이 있는 동안 다른 설정을 고르면 「다시 …」 단추(#cv-rerun)가 보인다(화살표 키로 고르기만 바꿔도 다시 처리하지 않게 — 누를 때만).
 * - 파일 넣기: 고르기 단추·끌어 놓기(쪽 어디든). 차례로 처리한다(queue.ts). 목록 하나는 설정 하나(queue.target) — 처음 넣을 때 고른 설정.
 * - 결과: 파일마다 진행·완료·실패(앱 열기 알림과 같은 글 — rules.ts), 내려받기. 「모두 ZIP으로 받기」는 다 끝난 뒤에(같은 이름은 「이름(2)」).
 *   525차: 다 바꾼 파일은 일부만 읽은 알림 뒤에 해석기 경고 줄(앱 열기 정보 탭 경고 칸과 같은 글)도 — 말없이 「완료」로 두지 않는다.
 * - 화면 글은 한국어 원문이고 번역층(app/i18n.ts)이 화면 언어로 옮긴다. 파일 이름·크기는 translate="no" 마디에 따로 둔다.
 *   실패·경고 글은 파일 글이 섞인 꼴(Mixed)이라 mixNodes로 옮겨 넣고(data-i18n-skip — 이름이 사전 열쇠와 같아도 바뀌지 않게) 화면 언어를 바꾸면 다시 넣는다(앱 알림 띠와 같은 길).
 * - 알림: 상태 칸(role=status, 처음부터 빈 채 붙어 있음)은 시작과 끝만 알린다(파일마다 알리지 않는다). 오류 칸(role=alert)은 ZIP 실패만.
 */
import { beginOpen, type ExportFormat, trackExport } from 'opencad-site-kit/analytics';
import { h } from '../app/dom';
import type { Mixed } from '../app/filetext';
import { fmtCount, formatBytes } from '../app/format';
import { mixNodes } from '../app/i18n';
import type { ParseNotice } from '../app/protocol';
import type { FileAdmit, FileQueue, Job, QueueHooks } from './queue';
import { BIG_FILE_BYTES, type Failure, ZIP_TOO_LARGE, zipEntryNames } from './rules';

/** 결과: 내려받을 Blob과 저장 이름(일부만 읽은 파일이면 그 알림, 525차: 해석기 경고 줄, 547차: 넣지 않은 것) */
export interface ToolResult {
  blob: Blob;
  name: string;
  notice?: ParseNotice;
  warnings?: readonly Mixed[];
  bent?: string;
  note?: string;
}

/** 쪽마다 다른 것 */
export interface ToolSpec<T, R extends ToolResult> {
  /** 쪽 이름(쪽 HTML과 어긋난 개발 오류 글) */
  page: string;
  /** 차례 만들기 — 화면이 고리(그리기·방문 통계)를 준다 */
  queue(hooks: QueueHooks<R>, admit?: FileAdmit): FileQueue<T, R>;
  /** 넘기기 전 거르기(앱이 여는 크기 한도) */
  admit?: FileAdmit;
  /** 지금 고른 설정 */
  selected(): T;
  /** 두 설정이 같은가(목록의 설정과 다르면 「다시 …」 단추) */
  same(a: T, b: T): boolean;
  /** 설정 칸의 입력(바뀌면 「다시 …」 단추를 다시 본다). 「설정 바꾸기」가 고른 것으로 초점을 옮긴다 */
  inputs: readonly HTMLInputElement[];
  /** 결과 칸 제목(글 조각 — 옮길 낱말은 마디를 나눈다) */
  title(target: T): (string | Node)[];
  /** 결과 줄의 옮기는 요약(「삼각형 1,234 · 단위 mm」 — 번역층이 옮긴다) */
  summary?(result: R): string;
  /** 결과 줄의 옮기지 않는 글(크기) */
  meta(result: R): string;
  /** 「모두 ZIP으로 받기」 파일 이름 */
  zipName(target: T): string;
  /** 방문 통계의 내보낸 형식(통계 목록에 없는 형식이면 undefined — 보내지 않는다) */
  format(target: T): ExportFormat | undefined;
  /** 다시 처리·목록 비우기로 돌던 일을 버릴 때(워커의 해석을 멈춘다 — 결과는 차례가 이미 버린다) */
  abort?(): void;
  /** 기다리는 파일을 다 돌았을 때(워커를 놓는다) */
  idle?(): void;
}

export interface FileTool<T, R extends ToolResult> {
  readonly queue: FileQueue<T, R>;
  dispose(): void;
}

interface Row {
  li: HTMLLIElement;
  nameId: string;
  /** 요약(옮김)·글(옮기지 않음) */
  sum: HTMLElement;
  sep: HTMLElement;
  meta: HTMLElement;
  state: HTMLElement;
  action: HTMLElement;
  extra: HTMLElement;
  /** 그린 상태(바뀔 때만 칸을 다시 만든다 — 진행은 막대 값만) */
  shown?: Job<unknown>['state'];
  bar?: HTMLProgressElement;
  /** 큰 파일 안내(크기 글 — 화면 언어를 바꾸면 번역층이 옮긴다) */
  note?: HTMLElement;
  /** 섞은 글 칸(실패·경고 — 화면 언어를 바꾸면 다시 넣는다) */
  mixed: [HTMLElement, Mixed][];
}

/** 마지막으로 쓴 원문(번역층이 옮긴 뒤의 보이는 글과 견주지 않는다) */
const written = new WeakMap<HTMLElement, string>();
/** 원문이 바뀔 때만 쓴다(진행마다 같은 글을 다시 넣어 번역층·화면 낭독기를 깨우지 않게) */
function setText(el: HTMLElement, text: string): void {
  if (written.get(el) === text) return;
  written.set(el, text);
  el.textContent = text;
}

/** 쪽 HTML의 칸(없으면 쪽 HTML과 어긋난 개발 오류 — 화면 글이 아니다) */
export function need<T extends Element>(root: ParentNode, selector: string, page: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`${page}: missing ${selector}`);
  return el;
}

/**
 * 내려받기(숨은 링크 — 앱 그림 저장 exporter.ts downloadBlob과 같은 길. 그 모듈은 그림 내보내기 창까지 한 조각이라 쪽 첫 화면에 끌어오지 않으려고 따로 둔다.
 * 글 없는 링크가 화면 낭독기 목록에 남지 않게 숨긴다)
 */
function saveBlob(blob: Blob, name: string): void {
  const a = h('a', { href: URL.createObjectURL(blob), download: name, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** 파일 끝 확장자(방문 통계 file_format — 이름 자체는 보내지 않는다. SKP가 아니면 공용 통계가 other로) */
const extOf = (name: string): string => name.split('.').pop() ?? 'other';

export function mountFileTool<T, R extends ToolResult>(root: HTMLElement, spec: ToolSpec<T, R>): FileTool<T, R> {
  const get = <E extends Element>(selector: string) => need<E>(root, selector, spec.page);
  const rerunBox = get<HTMLElement>('#cv-rerun-box');
  const rerun = get<HTMLButtonElement>('#cv-rerun');
  const drop = get<HTMLElement>('#cv-drop');
  const pick = get<HTMLButtonElement>('#cv-pick');
  const input = get<HTMLInputElement>('#cv-input');
  const status = get<HTMLElement>('#cv-status');
  const results = get<HTMLElement>('#cv-results');
  const title = get<HTMLElement>('#cv-results-title');
  const change = get<HTMLButtonElement>('#cv-change');
  const list = get<HTMLUListElement>('#cv-files');
  const alert = get<HTMLElement>('#cv-alert');
  const zip = get<HTMLButtonElement>('#cv-zip');
  const more = get<HTMLButtonElement>('#cv-more');
  const clear = get<HTMLButtonElement>('#cv-clear');
  const rows = new Map<number, Row>();
  let zipping = false;

  const announce = (text: string) => {
    status.textContent = text;
  };

  const queue = spec.queue(
    {
      // 파일 하나가 열기 하나(방문 통계) — 해석은 됐지만 바꿀 면이 없는 것은 열기는 됐다(앱도 그 파일을 연다)
      begin: (job) => {
        const attempt = beginOpen('local', extOf(job.file.name));
        return (failure?: Failure) => (failure && !failure.opened ? attempt.error(failure.kind) : attempt.success());
      },
      change: (job) => (job ? paint(job) : paintAll()),
      idle: () => {
        paintActions();
        spec.idle?.();
        const n = queue.jobs.length;
        if (!n) return;
        const done = queue.jobs.filter((j) => j.state === 'done').length;
        // 수는 앱과 같은 천 단위 꼴(fmtCount — 236차)
        if (done === n) announce(`파일 ${fmtCount(n)}개를 모두 변환했습니다.`);
        else if (!done) announce(`파일 ${fmtCount(n)}개를 모두 변환하지 못했습니다.`);
        else announce(`파일 ${fmtCount(n)}개 가운데 ${fmtCount(done)}개를 변환했고 ${fmtCount(n - done)}개는 변환하지 못했습니다.`);
      },
    },
    spec.admit,
  );

  // ---- 설정 고르기
  const paintPicker = () => {
    rerunBox.hidden = !queue.jobs.length || spec.same(spec.selected(), queue.target);
  };

  // ---- 결과 목록
  function rowOf(job: Job<R>): Row {
    let row = rows.get(job.id);
    if (row) return row;
    const nameId = `cv-file-${job.id}`;
    const sum = h('span', {});
    const sep = h('span', {});
    const meta = h('span', { translate: 'no' });
    const state = h('div', { class: 'cv-file-state' });
    const action = h('div', { class: 'cv-file-action' });
    const extra = h('div', { class: 'cv-file-extra' });
    const li = h('li', { class: 'cv-file' }, h('div', { class: 'cv-file-main' }, h('span', { class: 'cv-file-name', id: nameId, translate: 'no' }, job.file.name), h('span', { class: 'cv-file-meta' }, sum, sep, meta)), state, action, extra);
    row = { li, nameId, sum, sep, meta, state, action, extra, mixed: [] };
    rows.set(job.id, row);
    return row;
  }

  /** 섞은 글 한 줄(번역층은 건너뛰고 mixNodes가 지금 화면 언어로 — 언어를 바꾸면 refill) */
  function mixedLine(row: Row, cls: string, parts: Mixed): HTMLElement {
    const p = h('p', { class: cls, 'data-i18n-skip': '' }, ...mixNodes(parts));
    row.mixed.push([p, parts]);
    return p;
  }

  function paint(job: Job<R>): void {
    const row = rowOf(job);
    if (!row.li.isConnected) list.append(row.li);
    row.li.dataset.state = job.state;
    const r = job.result;
    const sum = r ? (spec.summary?.(r) ?? '') : '';
    setText(row.sum, sum);
    setText(row.sep, sum ? ' · ' : '');
    setText(row.meta, r ? spec.meta(r) : formatBytes(job.file.size));
    if (row.shown !== job.state) {
      row.shown = job.state;
      row.bar = undefined;
      row.note = undefined;
      row.mixed = [];
      if (job.state === 'waiting') row.state.replaceChildren(h('span', {}, '기다리는 중'));
      else if (job.state === 'working') {
        row.bar = h('progress', { max: '1', value: '0', 'aria-labelledby': row.nameId });
        row.state.replaceChildren(h('span', {}, '변환하는 중…'), row.bar);
      } else if (job.state === 'done') row.state.replaceChildren(h('span', { class: 'cv-ok' }, '완료'));
      else row.state.replaceChildren(h('span', { class: 'cv-err' }, '변환하지 못함'));
      if (job.state === 'done') {
        const save = h('button', { type: 'button', class: 'btn', 'aria-describedby': row.nameId }, '내려받기');
        save.addEventListener('click', () => download(job));
        row.action.replaceChildren(save);
      } else row.action.replaceChildren();
      const extra: HTMLElement[] = [];
      // 큰 파일은 미리 알린다(크기로 막지 않는다). 글은 아래에서 쓴다
      if ((job.state === 'waiting' || job.state === 'working') && job.file.size > BIG_FILE_BYTES) extra.push((row.note = h('p', { class: 'cv-file-note' })));
      if (job.state === 'failed' && job.failure) {
        extra.push(mixedLine(row, 'cv-file-error', job.failure.title));
        if (job.failure.text.length) extra.push(mixedLine(row, 'cv-file-hint', job.failure.text));
      }
      // 일부만 읽은 파일: 결과는 만들었고 앱이 열며 띄우는 경고와 같은 글을 줄 아래에
      if (job.state === 'done' && r?.notice) extra.push(mixedLine(row, 'cv-file-warn', r.notice.title), mixedLine(row, 'cv-file-hint', r.notice.text));
      // 525차: 해석기 경고 줄(앱 열기 정보 탭 경고 칸과 같은 글 — 알림에 든 줄은 워커가 뺐다). 줄마다 하나, 자르지 않는다
      if (job.state === 'done' && r?.warnings) for (const w of r.warnings) extra.push(mixedLine(row, 'cv-file-note', w));
      // 547차: 숨겨 두어 넣지 않은 것, 558차: 휘어 보일 무늬(앱 글만 — 번역층이 옮긴다)
      if (job.state === 'done') for (const note of [r?.bent, r?.note]) if (note) extra.push(h('p', { class: 'cv-file-note' }, note));
      row.extra.replaceChildren(...extra);
    }
    if (row.note) setText(row.note, `큰 파일(${formatBytes(job.file.size)})이라 변환하는 데 시간이 걸리고 메모리를 많이 씁니다. 쓰지 않는 다른 앱을 닫아 두면 좋습니다.`);
    if (row.bar) row.bar.value = job.progress;
    paintActions();
  }

  function paintAll(): void {
    const ids = new Set(queue.jobs.map((j) => j.id));
    for (const [id, row] of rows)
      if (!ids.has(id)) {
        row.li.remove();
        rows.delete(id);
      }
    for (const j of queue.jobs) paint(j);
    results.hidden = !queue.jobs.length;
    title.replaceChildren(...spec.title(queue.target));
    paintPicker();
    paintActions();
  }

  function paintActions(): void {
    zip.disabled = zipping || queue.active || !queue.jobs.some((j) => j.state === 'done');
  }

  function track(target: T): void {
    const format = spec.format(target);
    if (format) trackExport(format);
  }

  function download(job: Job<R>): void {
    if (!job.result) return;
    saveBlob(job.result.blob, job.result.name);
    track(queue.target);
  }

  async function zipAll(): Promise<void> {
    const done = queue.jobs.filter((j): j is Job<R> & { result: R } => j.state === 'done' && !!j.result);
    if (!done.length || zipping) return;
    const target = queue.target;
    zipping = true;
    paintActions();
    alert.textContent = '';
    announce('ZIP 파일을 만드는 중…');
    try {
      // ZIP 쓰기(CRC-32를 예제 파일 쓰기 모듈과 함께 쓴다)는 누를 때 받는다 — 쪽 첫 화면에 끌어오지 않게. 받지 못하면 아래 「만들지 못했습니다」
      const { buildZip } = await import('./zip');
      const names = zipEntryNames(done.map((j) => j.result.name));
      const entries = [];
      // 하나씩 읽는다(Blob을 한꺼번에 풀지 않는다)
      for (const [i, j] of done.entries()) entries.push({ name: names[i]!, data: new Uint8Array(await j.result.blob.arrayBuffer()) });
      saveBlob(await buildZip(entries), spec.zipName(target));
      track(target);
      announce('ZIP 파일을 만들었습니다.');
    } catch (e) {
      announce('');
      alert.textContent = e instanceof Error && e.message === ZIP_TOO_LARGE ? ZIP_TOO_LARGE : 'ZIP 파일을 만들지 못했습니다. 파일을 하나씩 내려받으세요.';
    } finally {
      zipping = false;
      paintActions();
    }
  }

  function addFiles(files: File[]): void {
    if (!files.length) return;
    alert.textContent = '';
    // 목록이 비었으면 지금 고른 설정으로 시작한다(목록이 있으면 그 설정 — 바꾸려면 「다시 …」)
    if (!queue.jobs.length) queue.target = spec.selected();
    // 빈 목록에 넣으면 「변환합니다」: 비운 뒤에도 cancel이 닿지 않는 앞 파일(변환기 조각을 받는 중 — lazyWork)이 끝날 때까지 active가 참이다(477차)
    const running = queue.jobs.length > 0 && queue.active;
    queue.add(files);
    announce(running ? `파일 ${fmtCount(files.length)}개를 더 넣었습니다.` : `파일 ${fmtCount(files.length)}개를 변환합니다.`);
  }

  // ---- 사건(dispose가 모두 뗀다 — 듣기마다 떼는 함수를 쥔다)
  const offs: (() => void)[] = [];
  const on = <K extends keyof HTMLElementEventMap>(el: EventTarget, type: K, fn: (ev: HTMLElementEventMap[K]) => void) => {
    el.addEventListener(type, fn as EventListener);
    offs.push(() => el.removeEventListener(type, fn as EventListener));
  };
  for (const el of spec.inputs) on(el, 'change', paintPicker);
  on(rerun, 'click', () => {
    queue.rerun(spec.selected());
    // 돌던 해석은 멈춘다(그 결과는 차례가 이미 버렸다 — 다음 파일은 새 설정으로)
    spec.abort?.();
    announce(`파일 ${fmtCount(queue.jobs.length)}개를 변환합니다.`);
    // 단추가 사라지니 초점을 결과 제목 옆 단추로(초점이 문서 처음으로 가지 않게)
    change.focus();
  });
  on(pick, 'click', () => input.click());
  on(more, 'click', () => input.click());
  // 끌어 놓는 칸의 빈 곳을 눌러도 고르기(단추는 키보드·화면 낭독기 길)
  on(drop, 'click', (ev) => {
    if (ev.target instanceof Element && ev.target.closest('.cv-drop') === drop && !ev.target.closest('button')) input.click();
  });
  on(input, 'change', () => {
    const files = [...(input.files ?? [])];
    // 같은 파일을 다시 고를 수 있게 비운다
    input.value = '';
    addFiles(files);
  });
  on(change, 'click', () => {
    // 고른 설정 단추로(없으면 첫 칸). 초점을 옮기면 브라우저가 그 칸을 보이는 곳으로 굴린다(따로 굴리지 않는다)
    (spec.inputs.find((x) => x.checked) ?? spec.inputs[0])?.focus();
  });
  on(zip, 'click', () => void zipAll());
  on(clear, 'click', () => {
    queue.clear();
    spec.abort?.();
    alert.textContent = '';
    announce('목록을 비웠습니다.');
    // 목록 칸이 숨으니 초점을 파일 고르기 단추로
    pick.focus();
  });
  // 쪽 어디에 놓아도 받는다(브라우저가 파일을 열어 쪽을 떠나지 않게)
  const carriesFiles = (ev: DragEvent) => !!ev.dataTransfer && [...ev.dataTransfer.types].includes('Files');
  let depth = 0;
  const doc = root.ownerDocument;
  on(doc, 'dragenter', (ev: DragEvent) => {
    if (!carriesFiles(ev)) return;
    ev.preventDefault();
    depth++;
    drop.classList.add('drag');
  });
  on(doc, 'dragover', (ev: DragEvent) => {
    if (!carriesFiles(ev)) return;
    ev.preventDefault();
    ev.dataTransfer!.dropEffect = 'copy';
  });
  on(doc, 'dragleave', (ev: DragEvent) => {
    if (!carriesFiles(ev) || --depth > 0) return;
    depth = 0;
    drop.classList.remove('drag');
  });
  on(doc, 'drop', (ev: DragEvent) => {
    if (!carriesFiles(ev)) return;
    ev.preventDefault();
    depth = 0;
    drop.classList.remove('drag');
    addFiles([...(ev.dataTransfer?.files ?? [])]);
  });
  // 화면 언어를 바꾸면 섞은 글(실패·경고)을 새 언어로 다시 넣는다(번역층이 건너뛰는 칸)
  on(root, 'languagechange' as keyof HTMLElementEventMap, () => {
    for (const row of rows.values()) for (const [el, parts] of row.mixed) el.replaceChildren(...mixNodes(parts));
  });

  paintPicker();
  pick.disabled = false;
  return {
    queue,
    dispose: () => {
      for (const off of offs.splice(0)) off();
    },
  };
}
