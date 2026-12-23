// @vitest-environment jsdom
/**
 * 559차: 「3D 파일 저장」 창(src/app/exportmesh.ts)과 저장할 범위(exportparts.ts).
 * (ㄱ) 범위 → STL 삼각형을 손셈(꼭짓점 × 배치 행렬, 거울이면 감는 차례를 뒤집음)과 하나씩 견준다: 파일을 막 연 상태·끈 태그·숨기기·분리·「숨긴 개체 보기」·장면이 다시 보인 개체,
 *     고른 것(겹친 그룹 안 노드·정의의 인스턴스 여럿·면·재질·그림), 범위 안에서 뺀 숨긴 면 수
 * (ㄴ) 모두 보이는 상태의 STL·OBJ·GLB는 범위 없이 만든 것(변환 쪽)과 바이트까지 같다
 * (ㄷ) 창: 고르기·저장·취소·공유·초점·Esc·빈 범위·오류, 연 파일이 바뀐 때
 * 모형은 두 파일 꼴(2021 이후·2020 이하 — tests/twowriters)로 메모리에서 만든다.
 */
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { createDoc, revealNodesFor, type Selection, type SkpDoc } from '../../src/app/doc';
import { SkpViewerApp } from '../../src/app/app';
import { MeshDialog, type MeshDialogHost } from '../../src/app/exportmesh';
import { exportScope, scopeEmpty, visibleParts } from '../../src/app/exportparts';
import { infoSections } from '../../src/app/infotab';
import { moreMenu, type MoreMenuHost } from '../../src/app/scenecam';
import { openingParts } from '../../src/app/tagnodes';
import { sampleSkpBytes } from '../../src/app/sample';
import type { MeshCut, MeshScope } from '../../src/app/protocol';
import { meshCuts } from '../../src/app/sections';
import { sceneToGlb } from '../../src/convert/glb';
import { sceneToMeshFile } from '../../src/convert/meshjob';
import { sceneToOutline } from '../../src/convert/outlinejob';
import { allCutFailure, MeshRefused, noFacesFailure } from '../../src/convert/rules';
import { plainText, type Mixed } from '../../src/app/filetext';
import { skpToScene } from '../../src/index';
import { mfcOf, vffOf, type Ents, type Model, type V } from '../twowriters';

// ───────────────────────── 모형과 손셈 ─────────────────────────

type M = number[];
/** 배치 행렬 13칸(3×3 행부터·옮김·w) */
const T = (x: number, y: number, z: number, L = [1, 0, 0, 0, 1, 0, 0, 0, 1]): M => [...L, x, y, z, 1];
const PTS: V[] = [[0, 0, 0], [10, 0, 0], [0, 20, 0], [0, 0, 30]];
const FACES = [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]];
const wedge = (mat?: number, more: Partial<Ents> = {}): Ents => ({ pts: PTS, faces: FACES.map((l) => ({ loops: [l], ...(mat === undefined ? {} : { mat }) })), ...more });

const [KNOB, DOOR, INNER, PAIR] = [T(100, 0, 0), T(200, 0, 0), T(0, 50, 0), T(0, 300, 0, [2, 0, 0, 0, 2, 0, 0, 0, 2])];
const FLIP = T(-200, 0, 0, [-1, 0, 0, 0, 1, 0, 0, 0, 1]);
const DEEP = T(10, 20, 30);
const GONE = T(0, -300, 0);
/** 손잡이 · 문짝(제 쐐기 + 손잡이) · 묶음 그룹(문짝을 두 배로) · 거울로 놓은 문짝(태그 「부속」) · 숨긴 손잡이 · 모형에 바로 그린 숨긴 삼각형 */
const MODEL: Model = {
  materials: [{ name: '나무', rgb: [150, 100, 50] }, { name: '칠', rgb: [20, 100, 50] }],
  layers: [{ name: 'Layer0' }, { name: '부속' }],
  defs: [
    { name: '손잡이', kind: 'component', ents: wedge() },
    { name: '문짝', kind: 'component', ents: wedge(0, { insts: [{ kind: 'component', def: 0, m: INNER, name: '안손잡이' }] }) },
    { name: '묶음', kind: 'group', ents: { insts: [{ kind: 'component', def: 1, m: DEEP, name: '깊은문' }] } },
  ],
  root: {
    pts: [[0, 0, -50], [10, 0, -50], [0, 10, -50]],
    faces: [{ loops: [[0, 1, 2]], hidden: true }],
    insts: [
      { kind: 'group', def: 2, m: PAIR, name: '두배' },
      { kind: 'component', def: 0, m: KNOB, name: '손잡이1', mat: 1 },
      { kind: 'component', def: 1, m: DOOR, name: '문' },
      { kind: 'component', def: 1, m: FLIP, name: '거울문', layer: 1 },
      { kind: 'component', def: 0, m: GONE, name: '숨은손잡이', hidden: true },
    ],
  },
};
const FORMATS = [['2021 이후', vffOf], ['2020 이하', mfcOf]] as const;

const put = (p: V, m: M): V => [0, 1, 2].map((r) => m[3 * r]! * p[0] + m[3 * r + 1]! * p[1] + m[3 * r + 2]! * p[2] + m[9 + r]!) as V;
/** 쐐기를 안쪽 배치부터 차례로 곱해 놓은 삼각형 넷(mm). 거울이면 감는 차례를 뒤집어 바깥을 보게 둔다 */
function solid(...ms: M[]): V[][] {
  const flips = ms.filter((m) => m[0]! * m[4]! * m[8]! < 0).length % 2 === 1;
  return FACES.map((f) => (flips ? [...f].reverse() : f).map((i) => ms.reduce(put, PTS[i]!).map((v) => v * 25.4) as V));
}
const near = (a: V, b: V): boolean => a.every((v, i) => Math.abs(v - b[i]!) < 0.02);
/** 두 삼각형 묶음이 감는 차례까지 하나씩 맞는가 */
function sameTris(got: V[][], want: V[][]): boolean {
  const left = [...want];
  for (const g of got) {
    const i = left.findIndex((w) => [0, 1, 2].some((k) => [0, 1, 2].every((v) => near(g[(v + k) % 3]!, w[v]!))));
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return !left.length;
}
const sceneOf = (bytes: Uint8Array): Scene3d => skpToScene(bytes, { name: 'm.skp', outline: true, extras: true, smooth: true, placements: true });
const docOf = (bytes: Uint8Array): SkpDoc => createDoc('m.skp', bytes.length, { scene: skpToScene(bytes, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });

/** 범위로 만든 STL: 삼각형(mm)과 뺀 숨긴 면 수 */
function stl(bytes: Uint8Array, scope: MeshScope): { tris: V[][]; hidden: number } {
  const r = sceneToMeshFile(sceneOf(bytes), 'm.skp', 'stl', undefined, undefined, scope);
  if (!r.triangles) return { tris: [], hidden: scope.hidden };
  const dv = new DataView(r.data);
  return {
    tris: Array.from({ length: dv.getUint32(80, true) }, (_, t) => [0, 1, 2].map((v) => [0, 1, 2].map((k) => dv.getFloat32(96 + 50 * t + 12 * v + 4 * k, true)) as V)),
    hidden: r.hidden ?? 0,
  };
}
const nodeOf = (d: SkpDoc, name: string): number => d.tree!.names.indexOf(name);
const SHOWN = { knob: solid(KNOB), door: solid(DOOR), doorKnob: solid(INNER, DOOR), flip: solid(FLIP), flipKnob: solid(INNER, FLIP), deep: solid(DEEP, PAIR), deepKnob: solid(INNER, DEEP, PAIR) };
const LOOSE: V[] = ([[0, 0, -50], [10, 0, -50], [0, 10, -50]] as V[]).map((p) => p.map((v) => v * 25.4) as V);

describe.each(FORMATS)('저장할 범위(%s): 화면에 보이는 것만', (_, of) => {
  const bytes = of(MODEL);
  const all = Object.values(SHOWN).flat();
  const check = (d: SkpDoc, want: V[][], hidden: number): void => {
    const got = stl(bytes, exportScope(d, { pictures: false, edges: false }));
    expect([got.tris.length, sameTris(got.tris, want), got.hidden]).toEqual([want.length, true, hidden]);
  };

  it('파일을 막 연 상태는 변환 쪽과 같은 구간 — 거울·두 배 그룹까지 손셈과 같고, 숨긴 다섯 면은 뺐다고 센다', () => {
    const d = docOf(bytes);
    const meshes = d.scene.meshes.length;
    expect(visibleParts(d).filter(([i]) => i < meshes)).toEqual(openingParts(d.scene));
    check(d, all, 5);
  });

  it('끈 태그·숨긴 노드·분리한 것은 빠지고 그만큼 숨긴 수가 는다', () => {
    const d = docOf(bytes);
    d.hiddenTags.add('부속');
    check(d, all.filter((t) => !SHOWN.flip.includes(t) && !SHOWN.flipKnob.includes(t)), 13);
    d.hiddenTags.clear();
    // 분리: 모형 바로 아래 것 가운데 「문」만 남긴다
    d.outline.forEach((o, i) => o.name === '문' || d.hiddenOutline.add(i));
    check(d, [...SHOWN.door, ...SHOWN.doorKnob], 25);
    d.hiddenOutline.clear();
    // 두 배 그룹 안의 손잡이 하나만 숨긴다
    const t = d.tree!;
    const deepKnob = t.names.findIndex((n, i) => n === '안손잡이' && t.names[t.parent[i]!] === '깊은문');
    d.hiddenNodes.add(deepKnob);
    check(d, all.filter((x) => !SHOWN.deepKnob.includes(x)), 9);
  });

  it('「숨긴 형상 보기」는 숨긴 면을, 「숨긴 개체 보기」는 숨긴 개체를 더한다', () => {
    const d = docOf(bytes);
    d.showHidden = true;
    check(d, [...all, LOOSE], 4);
    d.showHiddenObjects = true;
    check(d, [...all, LOOSE, ...solid(GONE)], 0);
    d.showHidden = false;
    check(d, [...all, ...solid(GONE)], 1);
  });
});

describe.each(FORMATS)('저장할 범위(%s): 고른 것만', (_, of) => {
  const bytes = of(MODEL);
  const pick = (d: SkpDoc, sel: Selection): { tris: V[][]; hidden: number } => stl(bytes, exportScope(d, { sel, pictures: false, edges: false }));

  it('겹친 그룹 안의 노드는 바깥 배치까지 곱한 모형 자리에, 정의는 놓인 인스턴스 모두(숨긴 하나는 뺀 수로)', () => {
    const d = docOf(bytes);
    const deep = pick(d, { kind: 'node', index: nodeOf(d, '깊은문') });
    expect([deep.tris.length, sameTris(deep.tris, [...SHOWN.deep, ...SHOWN.deepKnob]), deep.hidden]).toEqual([8, true, 0]);
    const flip = pick(d, { kind: 'node', index: nodeOf(d, '거울문') });
    expect([flip.tris.length, sameTris(flip.tris, [...SHOWN.flip, ...SHOWN.flipKnob])]).toEqual([8, true]);
    const knobs = pick(d, { kind: 'definition', name: '손잡이' });
    expect([knobs.tris.length, sameTris(knobs.tris, [...SHOWN.knob, ...SHOWN.doorKnob, ...SHOWN.flipKnob, ...SHOWN.deepKnob]), knobs.hidden]).toEqual([16, true, 4]);
  });

  it('고른 것 가운데 끈 태그의 몫은 빠지고, 고른 것이 모두 숨었으면 빈 범위', () => {
    const d = docOf(bytes);
    d.hiddenTags.add('부속');
    const doors = pick(d, { kind: 'definition', name: '문짝' });
    expect([doors.tris.length, sameTris(doors.tris, [...SHOWN.door, ...SHOWN.doorKnob, ...SHOWN.deep, ...SHOWN.deepKnob]), doors.hidden]).toEqual([16, true, 8]);
    expect(scopeEmpty(d, exportScope(d, { sel: { kind: 'node', index: nodeOf(d, '숨은손잡이') }, pictures: true, edges: true }))).toBe(true);
  });

  it('면 하나는 그 면만, 재질은 물려받은 것까지', () => {
    const d = docOf(bytes);
    const item = d.scene.meshes.findIndex((m, i) => openingParts(d.scene).some(([k]) => k === i) && m.indices!.length >= 6);
    const one = pick(d, { kind: 'face', item, start: 1, count: 1 });
    expect([one.tris.length, all1(one.tris[0]!)]).toEqual([1, true]);
    // 「칠」은 손잡이1에 칠한 것 — 칠하지 않은 손잡이의 면이 물려받는다
    const paint = pick(d, { kind: 'material', name: '칠' });
    expect([paint.tris.length, sameTris(paint.tris, SHOWN.knob)]).toEqual([4, true]);
  });
  const all1 = (t: V[]): boolean => Object.values(SHOWN).flat().some((w) => sameTris([t], [w]));
});

describe('장면이 다시 보인 숨긴 개체', () => {
  it.each(FORMATS)('%s: 그 개체를 숨기지 않는 장면이면 한 번만 들어가고 뺀 수에서 빠진다(「숨긴 개체 보기」를 함께 켜도 겹치지 않는다)', (_, of) => {
    const cam = { eye: [0, -50, 10] as V, target: [0, 0, 0] as V, up: [0, 0, 1] as V };
    const bytes = of({ ...MODEL, pages: [{ name: 'A', camera: cam, hidden: [] }, { name: 'B', camera: cam, hidden: [{ kind: 'instance', index: 4 }] }] });
    const d = docOf(bytes);
    expect(d.revealOf.size).toBeGreaterThan(0);
    const all = Object.values(SHOWN).flat();
    const run = (): (number | boolean)[] => {
      const r = stl(bytes, exportScope(d, { pictures: false, edges: false }));
      return [r.tris.length, sameTris(r.tris, r.tris.length === all.length ? all : [...all, ...solid(GONE)]), r.hidden];
    };
    expect(run()).toEqual([28, true, 5]);
    d.revealNodes = revealNodesFor(d, new Set())!;
    expect(run()).toEqual([32, true, 1]);
    d.showHiddenObjects = true;
    expect(run()).toEqual([32, true, 1]);
  });
});

describe('모형에 놓은 그림(Image)', () => {
  it.each(FORMATS)('%s: 고르거나 보여도 STL에는 넣지 않고 GLB 범위에만 넣는다', (_, of) => {
    const bytes = of({
      materials: [{ name: '사진', rgb: [120, 120, 120], texture: { file: 'p.png', width: 10, height: 10, avg: [120, 120, 120] } }],
      defs: [{ name: '사진', kind: 'image', ents: { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]], mat: 0 }] } }, { name: '쐐기', kind: 'component', ents: wedge() }],
      root: { insts: [{ kind: 'component', def: 1, m: T(0, 0, 0), name: '쐐기' }, { kind: 'image', def: 0, m: T(50, 0, 0) }] },
    });
    const d = docOf(bytes);
    const count = (s: MeshScope): number => s.parts.reduce((n, [i, r]) => n + (r ? r.reduce((k, x) => k + x.count, 0) : d.scene.meshes[i]!.indices!.length / 3), 0);
    expect([count(exportScope(d, { pictures: false, edges: false })), count(exportScope(d, { pictures: true, edges: false }))]).toEqual([4, 6]);
    const sel: Selection = { kind: 'node', index: d.tree!.kind.indexOf(2) };
    expect([scopeEmpty(d, exportScope(d, { sel, pictures: false, edges: false })), count(exportScope(d, { sel, pictures: true, edges: false }))]).toEqual([true, 2]);
  });
});

describe('변환 쪽과 같은 바이트', () => {
  it('모두 보이는 상태의 예제 집·합성 모형: STL·OBJ·GLB가 범위 없이 만든 것과 같다', () => {
    for (const bytes of [sampleSkpBytes(), ...FORMATS.map(([, of]) => of(MODEL))]) {
      const d = docOf(bytes);
      const hash = (b: ArrayBuffer | Uint8Array): string => Buffer.from(b as Uint8Array).toString('base64');
      for (const f of ['stl', 'obj'] as const) {
        const scoped = sceneToMeshFile(sceneOf(bytes), 'm.skp', f, undefined, undefined, exportScope(d, { pictures: false, edges: false }));
        const plain = sceneToMeshFile(sceneOf(bytes), 'm.skp', f);
        expect(hash(scoped.data) === hash(plain.data), f).toBe(true);
        expect({ ...scoped, data: 0 }).toEqual({ ...plain, data: 0 });
      }
      const none = { get: () => undefined } as unknown as Parameters<typeof sceneToGlb>[1];
      const glb = (scope?: MeshScope): string => hash(sceneToGlb(sceneOf(bytes), none, undefined, scope).data);
      expect(glb(exportScope(d, { pictures: true, edges: false })) === glb()).toBe(true);
    }
  });

  it('연 뒤에 파일이 바뀌어 그물 수나 삼각형 수가 다르면 만들지 않고 알린다', () => {
    const d = docOf(vffOf(MODEL));
    const other = vffOf({ ...MODEL, root: { ...MODEL.root, insts: MODEL.root.insts!.slice(1) } });
    expect(() => stl(other, exportScope(d, { pictures: false, edges: false }))).toThrow('파일이 연 뒤에 바뀌었습니다. 파일을 다시 연 다음 저장하세요.');
  });
});

// ───────────────────────── 창 ─────────────────────────

type Made = { file: File; format: string; scope: MeshScope | undefined; progress: (f: number) => void; done: (r: object) => void; fail: (e: unknown) => void; released: boolean };
const jobs = vi.hoisted(() => [] as unknown[]) as Made[];
vi.mock('../../src/convert/make', () => ({
  MeshMaker: class {
    private job: Made | null = null;
    make(file: File, t: { format: string }, progress: (f: number) => void, scope?: MeshScope): Promise<unknown> {
      return new Promise((done, fail) => {
        jobs.push((this.job = { file, format: t.format, scope, progress, done, fail, released: false }));
      });
    }
    release(): void {
      const j = this.job;
      if (!j) return;
      j.released = true;
      j.fail(new Error('해석을 멈췄습니다'));
    }
  },
}));

describe('3D 파일 저장 창', () => {
  const nav = navigator as unknown as Record<string, unknown>;
  const saved: string[] = [];
  const undo: (() => void)[] = [];
  let host: MeshDialogHost & { errors: string[]; tracked: string[]; d: SkpDoc | null; cutList: MeshCut[] };
  let dialog: MeshDialog;
  let opener: HTMLButtonElement;

  beforeAll(() => {
    const u = URL as unknown as Record<string, unknown>;
    const was = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = () => 'blob:a.test/1';
    u.revokeObjectURL = () => undefined;
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      saved.push(this.download);
    };
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = was), () => (HTMLAnchorElement.prototype.click = click));
  });
  afterAll(() => undo.forEach((f) => f()));
  afterEach(() => {
    dialog.close();
    document.body.replaceChildren();
    jobs.length = saved.length = 0;
    delete nav.share;
    delete nav.canShare;
  });

  const open = (): HTMLElement => {
    const bytes = vffOf(MODEL);
    const d = docOf(bytes);
    d.source = new Blob([bytes as BlobPart]);
    const errors: string[] = [];
    const tracked: string[] = [];
    opener = document.body.appendChild(document.createElement('button'));
    const home = document.body.appendChild(document.createElement('button'));
    host = { errors, tracked, d, cutList: [], cuts: () => host.cutList, doc: () => host.d, home: () => home, notify: (e: Mixed) => void errors.push(plainText(e)), track: (f) => void tracked.push(f) };
    dialog = new MeshDialog(host, document.body);
    opener.focus();
    dialog.open();
    return document.querySelector<HTMLElement>('.export-dialog')!;
  };
  const btn = (el: HTMLElement, label: string): HTMLButtonElement => [...el.querySelectorAll('button')].find((b) => b.textContent === label)!;
  const opt = (el: HTMLElement, label: string): HTMLInputElement => [...el.querySelectorAll('label')].find((l) => l.querySelector('span')?.textContent === label)!.querySelector('input')!;
  const status = (el: HTMLElement): string => el.querySelector('[aria-live]')!.textContent!;
  const file = (name = 'm.stl') => ({ blob: new Blob(['1234'], { type: 'model/stl' }), name, triangles: 28, meshes: 3 });

  it('열면 저장에 초점, STL·보이는 것만이 기본이고 모서리 선 고르기는 GLB에서만 보인다', () => {
    const el = open();
    expect([el.getAttribute('aria-label'), document.activeElement?.textContent]).toEqual(['3D 파일 저장', '저장']);
    expect([opt(el, 'STL').checked, opt(el, '화면에 보이는 것만').checked, opt(el, '모서리 선 넣기').checked]).toEqual([true, true, false]);
    const edges = opt(el, '모서리 선 넣기').closest('label')!;
    expect([edges.hidden, btn(el, '공유').hidden, btn(el, '취소').hidden]).toEqual([true, true, true]);
    opt(el, 'GLB').click();
    expect(edges.hidden).toBe(false);
    opt(el, 'OBJ').click();
    expect(edges.hidden).toBe(true);
  });

  it('저장: 연 파일과 화면의 범위를 넘기고, 끝나면 내려받아 넣지 않은 것까지 창에 남긴다', async () => {
    const el = open();
    host.d!.hiddenTags.add('부속');
    btn(el, '저장').click();
    expect([jobs.length, jobs[0]!.file.name, jobs[0]!.file.size, jobs[0]!.format]).toEqual([1, 'm.skp', host.d!.source!.size, 'stl']);
    expect(jobs[0]!.scope).toEqual(exportScope(host.d!, { pictures: false, edges: false }));
    expect([opt(el, 'STL').disabled, btn(el, '저장').hidden, document.activeElement?.textContent]).toEqual([true, true, '취소']);
    jobs[0]!.progress(0.5);
    expect(el.querySelector('progress')!.value).toBe(0.5);
    jobs[0]!.done({ ...file(), note: '숨긴 면은 넣지 않았습니다', warnings: [['경고 ', { file: '이름' }]] });
    await vi.waitFor(() => expect(saved).toEqual(['m.stl']), { interval: 5 });
    expect([jobs[0]!.released, document.activeElement?.textContent, btn(el, '취소').hidden, el.querySelector('progress')!.hidden]).toEqual([true, '저장', true, true]);
    expect([...el.querySelectorAll('[aria-live] > div')].map((x) => x.textContent)).toEqual(['m.stl', expect.stringContaining('4 B'), '경고 이름', '숨긴 면은 넣지 않았습니다']);
    expect([host.tracked, host.errors, dialog.isOpen]).toEqual([['stl'], [], true]);
  });

  it('취소·Esc·새 문서(닫기)는 워커를 끝내고 늦은 결과를 내려받지 않으며, 초점은 연 곳으로', async () => {
    const el = open();
    btn(el, '저장').click();
    btn(el, '취소').click();
    expect([jobs[0]!.released, status(el), document.activeElement?.textContent, btn(el, '저장').hidden]).toEqual([true, '저장을 취소했습니다.', '저장', false]);
    btn(el, '저장').click();
    btn(el, '취소').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect([jobs[1]!.released, dialog.isOpen, document.activeElement === opener]).toEqual([true, false, true]);
    for (const j of jobs) j.done(file());
    await new Promise((r) => setTimeout(r));
    expect([saved, host.errors, host.tracked]).toEqual([[], [], []]);
  });

  it('560차: 「단면으로 자른 모양으로」는 켜진 단면이 있을 때만 보이고 기본은 온전한 모양이다. 고르면 그 단면을 함께 넘기고, 단면을 옮기면 다시 만든다', async () => {
    const el = open();
    const box = opt(el, '단면으로 자른 모양으로');
    const about = (): string => el.querySelector('p.ex-status')!.textContent!;
    const whole = '단면으로 자른 자리와 그리기 방식은 담지 않습니다. 잘린 것도 온전한 모양으로 저장합니다.';
    expect([box.closest('label')!.hidden, box.checked, about()]).toEqual([true, false, whole]);
    // 창을 연 채 단면을 켠다
    host.cutList = [{ normal: [0, 0, 1], offset: 100, node: -1 }];
    dialog.refresh();
    expect(box.closest('label')!.hidden).toBe(false);
    btn(el, '저장').click();
    expect(jobs[0]!.scope!.cuts).toBeUndefined();
    jobs[0]!.done(file());
    await vi.waitFor(() => expect(saved).toHaveLength(1), { interval: 5 });
    box.click();
    expect(about()).toBe('켜진 단면이 자른 모양으로 저장합니다. 닫힌 입체는 자른 자리를 막습니다. 그리기 방식은 담지 않습니다.');
    btn(el, '저장').click();
    expect(jobs[1]!.scope).toEqual({ ...exportScope(host.d!, { pictures: false, edges: false }), cuts: host.cutList });
    jobs[1]!.done({ ...file(), open: '막지 않았습니다' });
    await vi.waitFor(() => expect(saved).toHaveLength(2), { interval: 5 });
    expect(status(el)).toContain('막지 않았습니다');
    // 그대로면 만든 파일을 다시 쓰고, 단면을 옮기면 다시 만든다
    btn(el, '저장').click();
    await vi.waitFor(() => expect(saved).toHaveLength(3), { interval: 5 });
    expect(jobs).toHaveLength(2);
    host.cutList = [{ normal: [0, 0, 1], offset: 50, node: -1 }];
    btn(el, '저장').click();
    expect(jobs[2]!.scope!.cuts![0]!.offset).toBe(50);
    jobs[2]!.fail(new MeshRefused(allCutFailure()));
    await vi.waitFor(() => expect(host.errors).toEqual(['단면으로 자르고 남은 것이 없습니다.']), { interval: 5 });
    // 고른 채로 단면을 모두 끄면 칸이 사라지고 온전한 모양으로 돌아간다
    host.cutList = [];
    dialog.refresh();
    expect([box.closest('label')!.hidden, about()]).toEqual([true, whole]);
    btn(el, '저장').click();
    expect(jobs[3]!.scope!.cuts).toBeUndefined();
  });

  it('560차: 낮은 화면(휴대폰 가로)은 형식 묶음과 담을 것 묶음을 두 칸으로 나란히 두고 저장 단추를 오른쪽 묶음 아래에 둔다', () => {
    const el = open();
    const sides = [...el.children].filter((c) => c.classList.contains('ex-side'));
    expect(sides.map((s) => [...s.querySelectorAll('label > span')].map((l) => l.textContent))).toEqual([['STL', 'OBJ', 'GLB', 'DXF', '모서리 선 넣기'], ['화면에 보이는 것만', '고른 것만', '단면으로 자른 모양으로', '원처럼 그려진 다각형을 원·호로']]);
    expect([el.classList.contains('ex-mesh'), sides[0]!.nextElementSibling === sides[1], btn(el, '저장').parentElement!.className]).toEqual([true, true, 'ex-acts']);
    const css = readFileSync('src/app/styles.css', 'utf8');
    const low = css.slice(css.indexOf('@media (max-height: 499.98px) and (min-width: 520px) {\n  .ex-mesh {'));
    const block = low.slice(0, low.indexOf('\n}\n'));
    for (const rule of ['grid-template-columns: repeat(2, minmax(0, 1fr))', '.ex-mesh > .ex-side + .ex-side {\n    grid-column: 2;', '.ex-mesh > .ex-acts {\n    grid-column: 2;']) expect(block).toContain(rule);
    // 562차: 형식이 넷이면 창이 높이 끝에 닿는다 — 남는 몫(fr)에 걸친 칸은 제 높이를 잃어 DXF 줄이 안내 글에 겹쳤다
    expect(block.match(/grid-template-rows: ([^;]+);/)![1]).toBe('max-content minmax(max-content, 0) auto');
  });

  it('562차: 알림 줄은 번역층이 글을 옮긴 뒤에 굴려 보인다(옮긴 글의 줄 수가 달라도 마지막 줄까지)', async () => {
    const el = open();
    const order: string[] = [];
    const watch = new MutationObserver(() => order.push('옮김'));
    watch.observe(el, { childList: true, subtree: true });
    const status = [...el.querySelectorAll<HTMLElement>('.ex-status')].at(-1)!;
    status.scrollIntoView = () => void order.push('굴림');
    opt(el, '고른 것만').click();
    btn(el, '저장').click();
    await vi.waitFor(() => expect(order).toContain('굴림'), { interval: 5 });
    watch.disconnect();
    expect(status.textContent).not.toBe('');
    expect(order.indexOf('옮김')).toBeLessThan(order.indexOf('굴림'));
    expect(order.indexOf('옮김')).toBeGreaterThanOrEqual(0);
  });

  it('고른 것이 없거나 보이지 않으면 워커를 띄우지 않고 창에서 알린다', () => {
    const el = open();
    opt(el, '고른 것만').click();
    btn(el, '저장').click();
    expect(status(el)).toBe('고른 것이 없습니다. 3D 보기나 구성 탭에서 고른 뒤 다시 누르세요.');
    host.d!.selection = { kind: 'node', index: nodeOf(host.d!, '숨은손잡이') };
    btn(el, '저장').click();
    expect([status(el), jobs.length]).toEqual(['고른 것에 저장할 수 있는 보이는 면이 없습니다.', 0]);
    // 모두 끈 화면
    opt(el, '화면에 보이는 것만').click();
    host.d!.outline.forEach((_, i) => host.d!.hiddenOutline.add(i));
    btn(el, '저장').click();
    expect([status(el), jobs.length]).toEqual(['화면에 저장할 수 있는 면이 없습니다.', 0]);
    host.d!.hiddenOutline.clear();
    opt(el, '고른 것만').click();
    host.d!.selection = { kind: 'definition', name: '문짝' };
    btn(el, '저장').click();
    expect(jobs[0]!.scope).toEqual(exportScope(host.d!, { sel: host.d!.selection, pictures: false, edges: false }));
  });

  it('562차: DXF — 보는 쪽(원근은 눈의 자리, 평행은 방향)과 고른 면을 넘기고, 셈·알아 둘 것을 창에 적는다', async () => {
    const el = open();
    const about = (): string => el.querySelector('p.ex-status')!.textContent!;
    opt(el, 'DXF').click();
    expect([about(), opt(el, '모서리 선 넣기').closest('label')!.hidden]).toEqual(['고른 면이나 가장 넓은 평평한 쪽의 윤곽을 실제 크기로 저장합니다. 지금 화면에서 보는 쪽의 모양이고, 구멍은 다른 도면층에 둡니다. 판 부품을 모두 늘어놓은 DXF는 정보 탭의 「판 부품 목록」에서 저장합니다.', true]);
    const all = exportScope(host.d!, { pictures: false, edges: false });
    btn(el, '저장').click();
    // 카메라를 모르면 위에서
    expect([jobs[0]!.format, jobs[0]!.scope]).toEqual(['dxf', { ...all, outline: { from: [0, 0, 1, 0], guess: false } }]);
    const info = { outer: 1, holes: 4, open: 0, circles: 4, arcs: 0, rough: 0, size: [400, 300.125], unit: 'mm', cuts: 0 };
    jobs[0]!.done({ ...file('m.dxf'), triangles: 0, outline: info });
    await vi.waitFor(() => expect(saved).toEqual(['m.dxf']), { interval: 5 });
    const rows = (): (string | null)[] => [...el.querySelectorAll('[aria-live] > div')].map((x) => x.textContent);
    expect([rows(), host.tracked]).toEqual([['m.dxf', '바깥 윤곽 1개 · 구멍 4개 · 원 4개', '실제 크기 400 × 300.13 mm · 4 B'], ['dxf']]);

    // 앞(-Y)에서 원근으로: 눈의 자리. 고른 면이면 범위는 보이는 것 전부이고 그 면을 함께 넘긴다
    const cam = { target: [10, 20, 30], distance: 100, yaw: 0, pitch: 0, projection: 'perspective', fovY: 0.6 } as const;
    host.view = () => ({ ...cam, target: [...cam.target] });
    const runs = (host.d!.scene.meta!.faceRuns as Uint32Array[])[1]!;
    host.d!.selection = { kind: 'face', item: 1, start: runs[1]!, count: runs[2]! - runs[1]! };
    opt(el, '고른 것만').click();
    btn(el, '저장').click();
    const back = [0, 1, 2].map((k) => (jobs[1]!.scope!.outline!.from[k]! - cam.target[k]!) / 100);
    expect(Math.hypot(...back)).toBeCloseTo(1, 9);
    expect(jobs[1]!.scope).toEqual({ ...all, outline: { from: [...jobs[1]!.scope!.outline!.from.slice(0, 3), 1], guess: false, face: [1, runs[1]!] } });
    // 그 범위로 정말 만들면 그 면 하나의 윤곽이다
    expect(sceneToOutline(host.d!.scene, 'm.skp', jobs[1]!.scope!).outline).toMatchObject({ outer: 1, holes: 0, unit: 'in' });
    jobs[1]!.done({ ...file('m.dxf'), triangles: 0, outline: { ...info, circles: 0, arcs: 3, open: 2, rough: 5, inner: true, cuts: 2, unit: 'in', size: [10.12345, 5] } });
    await vi.waitFor(() => expect(saved).toHaveLength(2), { interval: 5 });
    expect(rows().slice(1)).toEqual([
      '바깥 윤곽 1개 · 구멍 4개 · 호 3개',
      '실제 크기 10.1235 × 5 in · 4 B',
      '단면 2개의 윤곽을 나란히 두었습니다.',
      '닫힌 고리가 아닌 선이 2개 있습니다(도면층 OPEN).',
      '원이 아닌 휜 곳 5개는 꺾은선으로 저장했습니다.',
      '면 안을 나눈 선은 넣지 않았습니다.',
    ]);
    // 평행 투영은 방향만
    host.view = () => ({ ...cam, target: [...cam.target], projection: 'orthographic' });
    btn(el, '저장').click();
    expect(jobs[2]!.scope!.outline!.from).toEqual([...back.map((v) => expect.closeTo(v, 9)), 0]);
    // 단면을 켠 채 고르면 자른 자리의 윤곽
    jobs[2]!.done({ ...file('m.dxf'), triangles: 0, outline: 'bent' });
    await vi.waitFor(() => expect(status(el)).toBe('휜 면은 윤곽으로 저장할 수 없습니다. 평평한 면을 고른 뒤 다시 저장하세요.'), { interval: 5 });
    expect([saved.length, host.errors, btn(el, '저장').hidden]).toEqual([2, [], false]);
    host.cutList = [{ normal: [0, 0, 1], offset: 100, node: -1 }];
    dialog.refresh();
    opt(el, '단면으로 자른 모양으로').click();
    expect(about()).toBe('켜진 단면이 자른 자리의 윤곽을 실제 크기로 저장합니다. 잘라 낸 쪽에서 본 모양이고, 구멍은 다른 도면층에 둡니다.');
    btn(el, '저장').click();
    expect([jobs[3]!.scope!.cuts, jobs[3]!.scope!.outline!.face]).toEqual([host.cutList, undefined]);
    // 563차: 원처럼 그려진 다각형 — 켜지 않으면 있다고만 알리고, 켜면 바꾼 수를 적는다. 이 칸은 DXF에서만 보인다
    const guess = opt(el, '원처럼 그려진 다각형을 원·호로');
    const last = (): string => rows().at(-1)!;
    expect([jobs[3]!.scope!.outline!.guess, guess.checked]).toEqual([false, false]);
    jobs[3]!.done({ ...file('m.dxf'), triangles: 0, outline: { ...info, guessed: 2 } });
    await vi.waitFor(() => expect(last()).toBe('원처럼 그려진 다각형이 2개 있습니다. 파일에 원으로 적혀 있지 않아 꺾은선으로 저장했습니다.'), { interval: 5 });
    guess.click();
    btn(el, '저장').click();
    expect(jobs[4]!.scope!.outline!.guess).toBe(true);
    jobs[4]!.done({ ...file('m.dxf'), triangles: 0, outline: { ...info, guessed: 2 } });
    await vi.waitFor(() => expect(last()).toBe('다각형 2개를 원·호로 저장했습니다.'), { interval: 5 });
    opt(el, 'STL').click();
    expect(guess.closest('label')!.hidden).toBe(true);
  });

  it('메모리 부족 등 실패와 만들 수 없는 파일은 알림으로, 창은 다시 누를 수 있다', async () => {
    const el = open();
    btn(el, '저장').click();
    jobs[0]!.fail(new Error('메모리가 모자랍니다'));
    await vi.waitFor(() => expect(host.errors).toEqual(['메모리가 모자랍니다']), { interval: 5 });
    expect([status(el), btn(el, '저장').hidden]).toEqual(['', false]);
    btn(el, '저장').click();
    jobs[1]!.fail(new MeshRefused(noFacesFailure()));
    await vi.waitFor(() => expect(host.errors).toHaveLength(2), { interval: 5 });
    expect(host.errors[1]).toBe(plainText(noFacesFailure().text));
    expect(saved).toEqual([]);
  });

  it('공유: 형식을 받는 브라우저에서만 단추, 누름 시간이 지나 거절되면 만든 파일로 한 번 더 — 보이는 것이 바뀌면 다시 만든다', async () => {
    const shared: string[] = [];
    let deny = true;
    nav.canShare = (x: { files: File[] }) => x.files[0]!.name.endsWith('.glb');
    nav.share = async (x: { files: File[] }) => {
      if (deny) throw Object.assign(new Error('x'), { name: 'NotAllowedError' });
      shared.push(x.files[0]!.name);
    };
    const el = open();
    expect(btn(el, '공유').hidden).toBe(true);
    opt(el, 'GLB').click();
    expect(btn(el, '공유').hidden).toBe(false);
    btn(el, '공유').click();
    jobs[0]!.done(file('m.glb'));
    await vi.waitFor(() => expect(status(el)).toBe('파일이 준비되었습니다. "공유"를 한 번 더 누르세요.'), { interval: 5 });
    deny = false;
    btn(el, '공유').click();
    await vi.waitFor(() => expect(shared).toEqual(['m.glb']), { interval: 5 });
    expect([jobs.length, host.tracked, saved]).toEqual([1, ['glb'], []]);
    host.d!.hiddenTags.add('부속');
    btn(el, '저장').click();
    expect(jobs.length).toBe(2);
  });

  it('공유 창이 떠 있는 동안 또 누르면 버리고, 창을 닫은 뒤의 실패는 알리지 않는다', async () => {
    let calls = 0;
    let fail: (e: Error) => void = () => {};
    nav.canShare = () => true;
    nav.share = () => new Promise<void>((_ok, no) => (calls++, (fail = no)));
    const el = open();
    btn(el, '공유').click();
    jobs[0]!.done(file());
    await vi.waitFor(() => expect(calls).toBe(1), { interval: 5 });
    btn(el, '공유').click();
    btn(el, '저장').click();
    await Promise.resolve();
    expect([calls, jobs.length, saved]).toEqual([1, 1, []]);
    fail(new Error('앱이 닫혔습니다'));
    await vi.waitFor(() => expect(host.errors).toHaveLength(1), { interval: 5 });
    btn(el, '공유').click();
    await vi.waitFor(() => expect(calls).toBe(2), { interval: 5 });
    dialog.close();
    fail(new Error('늦은 실패'));
    // 거절이 다 지나간 뒤에도 알림은 앞의 하나
    await Promise.resolve().then(() => undefined);
    await Promise.resolve();
    expect([host.errors.length, host.tracked]).toEqual([1, []]);
  });
});

describe('입구', () => {
  it('정보 탭 파일 절의 단추와 「보기 설정」 메뉴(넓은 화면·휴대폰) — 부를 곳이 없으면 단추도 없다', () => {
    const d = docOf(vffOf(MODEL));
    const save = vi.fn();
    const find = (fn?: () => void): HTMLButtonElement | undefined => [...infoSections(d, () => undefined, undefined, undefined, undefined, fn)[0]!.querySelectorAll('button')].find((b) => b.textContent === '3D 파일 저장…');
    expect(find()).toBeUndefined();
    find(save)!.click();
    const saveMesh = vi.fn();
    const app = { history: { canBack: () => false, canForward: () => false }, measureTool: null, els: { fovRange: document.createElement('input'), walkBtn: document.createElement('button') }, saveMesh } as unknown as MoreMenuHost;
    for (const phone of [false, true]) {
      const labels = moreMenu(app, phone, phone, []);
      const at = labels.findIndex((x) => x.label === '3D 파일 저장…');
      expect(at).toBeGreaterThanOrEqual(0);
      if (phone) expect(labels[at - 1]!.label).toBe('그림 저장…');
      labels[at]!.run!();
    }
    expect([save.mock.calls.length, saveMesh.mock.calls.length]).toEqual([1, 2]);
  });

  it('실제 앱: 누르면 창을 열고 다시 누르면 닫으며, 만드는 중에 닫으면 워커를 끝낸다', async () => {
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    history.replaceState(null, '', '/opencad-skp/');
    const app = new SkpViewerApp(root) as unknown as { mount(): void; doc: SkpDoc | null; saveMesh(): void; meshDialog: MeshDialog | null };
    app.mount();
    const shown = (): HTMLElement | null => document.querySelector('.export-dialog');
    app.saveMesh();
    expect(shown()).toBeNull();
    const bytes = vffOf(MODEL);
    app.doc = docOf(bytes);
    app.doc.source = new Blob([bytes as BlobPart]);
    app.saveMesh();
    await vi.waitFor(() => expect(shown()?.getAttribute('aria-label')).toBe('3D 파일 저장'), { interval: 5 });
    app.saveMesh();
    expect(shown()).toBeNull();
    app.saveMesh();
    [...shown()!.querySelectorAll('button')].find((b) => b.textContent === '저장')!.click();
    expect([jobs.length, jobs[0]!.released]).toEqual([1, false]);
    app.meshDialog!.close();
    expect([jobs[0]!.released, shown()]).toEqual([true, null]);
    app.doc = null;
    document.body.replaceChildren();
    history.replaceState(null, '', '/');
    jobs.length = 0;
  });
});

describe('560차: 켜진 단면 → 자르기(sections.ts meshCuts)', () => {
  it('뒤집기는 코어의 법선·자리에 든 대로, 그룹 안 단면은 그 노드로, 모형 단면·축 단면은 -1로', () => {
    const s = (id: string | undefined, normal: V, offset: number) => ({ id, normal, offset });
    const v = { sections: [s(undefined, [0, 0, -1], -40), s('skp-section-1', [1, 0, 0], 7), s('skp-section-0', [0, 1, 0], 3), s('skp-section-9', [0, 1, 0], 2)] } as unknown as Parameters<typeof meshCuts>[0];
    const d = { sectionPlanes: [{ index: 0, node: -1 }, { index: 1, node: 5 }] } as unknown as Parameters<typeof meshCuts>[1];
    expect(meshCuts(v, d)).toEqual([
      { normal: [0, 0, -1], offset: -40, node: -1 },
      { normal: [1, 0, 0], offset: 7, node: 5 },
      { normal: [0, 1, 0], offset: 3, node: -1 },
      { normal: [0, 1, 0], offset: 2, node: -1 },
    ]);
  });
});
