import { deflateRawSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { skpToScene } from '../src/index';
import { inflateRaw, inflateRawPartial } from '../src/inflate';
import { readModelDat } from '../src/model';
import { MAX_TREE_NODES, buildSceneParts } from '../src/scene';
import { readZipDirectory, scanZipLocal } from '../src/zip';
import { IDENTITY13, base, concat, edge, entities, face, instance, modelDat, skpFile, tlv, u16, u32, vertex } from './build';

/** 정사각형 n×n개를 모형에 바로 놓은 모형(model.dat를 크게) */
function gridModel(n: number): Uint8Array {
  const vertices: Uint8Array[] = [];
  const edges: Uint8Array[] = [];
  const faces: Uint8Array[] = [];
  let id = 10;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = [id, id + 1, id + 2, id + 3];
      vertices.push(vertex(v[0]!, i, j, 0), vertex(v[1]!, i + 0.8, j, 0), vertex(v[2]!, i + 0.8, j + 0.8, 0), vertex(v[3]!, i, j + 0.8, 0));
      const e = [id + 4, id + 5, id + 6, id + 7];
      for (let k = 0; k < 4; k++) edges.push(edge(e[k]!, v[k]!, v[(k + 1) % 4]!));
      faces.push(
        face(
          id + 8,
          [0, 0, 1, 0],
          [
            [
              [e[0]!, false],
              [e[1]!, false],
              [e[2]!, false],
              [e[3]!, false],
            ],
          ],
        ),
      );
      id += 9;
    }
  return modelDat({ root: entities(undefined, { vertices, edges, faces }) });
}

const triCount = (s: ReturnType<typeof skpToScene>): number => s.meshes.reduce((a, m) => a + (m.indices?.length ?? 0) / 3, 0);

describe('잘린 파일', () => {
  it('어디서 잘려도 멈추지 않고, model.dat 안에서 잘리면 읽은 앞부분(모서리·면)을 살리며 경고한다', () => {
    const file = skpFile(gridModel(30)); // 면 900개, model.dat는 DEFLATE
    const full = triCount(skpToScene(file));
    expect(full).toBe(1800);
    const dir = readZipDirectory(file)!;
    const local = dir.find((d) => d.name === 'model.dat')!.localOffset;
    let withGeometry = 0;
    let withFaces = 0;
    const t0 = performance.now();
    for (let k = 1; k <= 40; k++) {
      const cut = Math.floor((file.length * k) / 41);
      const s = skpToScene(file.subarray(0, cut));
      expect(s.warnings!.length).toBeGreaterThan(0);
      const tris = triCount(s);
      const segs = s.lines.reduce((a, l) => a + l.positions.length / 6, 0);
      expect(tris).toBeLessThanOrEqual(full);
      if (tris + segs > 0) {
        withGeometry++;
        expect(s.meta?.damaged).toBe(true);
        expect(cut).toBeGreaterThan(local);
      }
      if (tris > 0) withFaces++;
    }
    // 요소 묶음 안 차례가 정점 → 모서리 → 면이라, 정점 목록 뒤에서 잘리면 모서리가, 면 목록에서 잘리면 면도 보인다
    expect(withGeometry).toBeGreaterThan(15);
    expect(withFaces).toBeGreaterThan(5);
    expect(performance.now() - t0).toBeLessThan(20_000);
  });

  it('저장(무압축) model.dat가 면 목록에서 잘려도 앞부분 면을 살린다', () => {
    const file = skpFile(gridModel(20), { deflate: false });
    const s = skpToScene(file.subarray(0, Math.floor(file.length * 0.85)));
    const tris = triCount(s);
    expect(tris).toBeGreaterThan(50);
    expect(tris).toBeLessThan(800);
    expect(s.warnings!.some((w) => w.includes('잘렸'))).toBe(true);
  });

  it('지역 머리 따라가기: 데이터 서술자 없이 이어진 항목과 잘린 마지막 항목', () => {
    const file = skpFile(gridModel(5));
    const scan = scanZipLocal(file, 0);
    expect(scan.items.map((i) => i.name)).toEqual(['meta/meta.dat', 'model.dat']);
    expect(scan.truncated).toBe(false);
    const cut = scanZipLocal(file.subarray(0, file.length - 400), 0);
    expect(cut.items.at(-1)!.truncated).toBe(true);
    expect(cut.truncated).toBe(true);
    expect(scanZipLocal(new Uint8Array(100), 0).items).toEqual([]);
  });
});

describe('깨진 ZIP·TLV 길이', () => {
  it('ZIP 중앙 목록이 깨지면 지역 머리로 찾아 읽는다', () => {
    const file = skpFile(gridModel(4)).slice();
    const eocd = file.length - 22;
    // 중앙 목록 위치를 엉뚱하게 → 앞붙이 길이가 음수
    new DataView(file.buffer).setUint32(eocd + 16, 0x7fffffff, true);
    const s = skpToScene(file);
    expect(triCount(s)).toBe(32);
    expect(s.warnings!.some((w) => w.includes('꾸러미(ZIP) 목록이 없거나 깨져'))).toBe(true);
    // 항목 수를 부풀려 중앙 목록을 넘겨 읽게 → 오류 대신 지역 머리로
    const f2 = skpFile(gridModel(4)).slice();
    new DataView(f2.buffer).setUint16(f2.length - 22 + 10, 900, true);
    expect(triCount(skpToScene(f2))).toBe(32);
  });

  it('모형 요소의 면 목록 길이가 깨지면 그 앞 면까지 읽고 경고한다', () => {
    const verts = [vertex(1, 0, 0, 0), vertex(2, 1, 0, 0), vertex(3, 0, 1, 0)];
    const edges = [edge(4, 1, 2), edge(5, 2, 3), edge(6, 3, 1)];
    const f = face(
      7,
      [0, 0, 1, 0],
      [
        [
          [4, false],
          [5, false],
          [6, false],
        ],
      ],
    );
    // 면 하나 + 길이가 목록을 넘는 가짜 면 머리
    const bogus = concat([u16(0x0dac), u32(1_000_000)]);
    const root = tlv(0x1388, base(undefined), tlv(0x1389, ...verts), tlv(0x138a, ...edges), tlv(0x138b, f, bogus));
    const s = skpToScene(skpFile(modelDat({ root })));
    expect(triCount(s)).toBe(1);
    expect(s.warnings!.some((w) => w.includes('면 목록이 깨져'))).toBe(true);
    expect(s.meta?.damaged).toBe(true);
  });

  it('DEFLATE를 망가뜨려도 예외 없이 끝난다', () => {
    const file = skpFile(gridModel(12));
    let seed = 11;
    const rnd = (n: number): number => {
      seed = (seed * 1103515245 + 12345) >>> 0;
      return (seed >>> 8) % n;
    };
    const t0 = performance.now();
    for (let k = 0; k < 150; k++) {
      const bad = file.slice();
      for (let j = 0; j < 3; j++) bad[80 + rnd(bad.length - 80)] = rnd(256);
      expect(() => skpToScene(bad)).not.toThrow();
    }
    expect(performance.now() - t0).toBeLessThan(30_000);
  });
});

describe('순환·불어나는 컴포넌트', () => {
  it('서로를 품는 정의(A→B→A)와 자기 자신을 품는 정의는 끊고 경고한다', () => {
    const tri = {
      vertices: [vertex(1, 0, 0, 0), vertex(2, 1, 0, 0), vertex(3, 0, 1, 0)],
      edges: [edge(4, 1, 2), edge(5, 2, 3), edge(6, 3, 1)],
      faces: [
        face(
          7,
          [0, 0, 1, 0],
          [
            [
              [4, false],
              [5, false],
              [6, false],
            ],
          ],
        ),
      ],
    };
    const a = entities(50, { ...tri, components: [instance(8, 60, IDENTITY13)] });
    const b = entities(60, { ...tri, components: [instance(9, 50, IDENTITY13), instance(10, 60, IDENTITY13)] });
    const model = modelDat({
      definitions: [
        { name: 'A', entities: a },
        { name: 'B', entities: b },
      ],
      root: entities(undefined, { components: [instance(11, 50, IDENTITY13)] }),
    });
    const s = skpToScene(skpFile(model), { outline: true });
    expect(triCount(s)).toBe(2);
    expect(s.warnings!.some((w) => w.includes('자기 자신을 품거나'))).toBe(true);
    expect((s.meta!.tree as { count: number }).count).toBe(2);
  });

  /**
   * D0 ⊃ 2×D1 ⊃ … ⊃ 2×D(n−1) → 배치 2^n. 528차: 배치 한도(MAX_PLACEMENTS — 시험은 maxPlacements로 낮춤)는 형상 없이 이어진 배치 수만 센다 —
   * 형상이 있는 배치는 메모리가 한도(못 잡으면 메모리 부족 알림 — oom.ts)라 수로 자르지 않고, 형상 없는 배치만 끝없이 불어날 수 있다(시간만 들고 메모리는 늘지 않음).
   * leaf: 끝 정의에 삼각형을 둘지, tail: 뿌리에서 깊은 정의 뒤에 놓는 표시 삼각형
   */
  const deepDefs = (n: number, leaf: boolean, tail: boolean): ReturnType<typeof readModelDat> => {
    const defs: { name: string; entities: Uint8Array }[] = [];
    const triangle = (id: number): Uint8Array =>
      entities(id, {
        vertices: [vertex(1, 0, 0, 0), vertex(2, 1, 0, 0), vertex(3, 0, 1, 0)],
        edges: [edge(4, 1, 2), edge(5, 2, 3), edge(6, 3, 1)],
        faces: [
          face(
            7,
            [0, 0, 1, 0],
            [
              [
                [4, false],
                [5, false],
                [6, false],
              ],
            ],
          ),
        ],
      });
    for (let d = 0; d < n; d++) {
      const id = 100 + d;
      if (d === n - 1) defs.push({ name: `D${d}`, entities: leaf ? triangle(id) : entities(id, {}) });
      else defs.push({ name: `D${d}`, entities: entities(id, { components: [instance(8, id + 1, IDENTITY13), instance(9, id + 1, IDENTITY13)] }) });
    }
    if (tail) defs.push({ name: '표시', entities: triangle(99) });
    const root = entities(undefined, { components: [instance(10, 100, IDENTITY13), ...(tail ? [instance(11, 99, IDENTITY13)] : [])] });
    return readModelDat(modelDat({ definitions: defs, root }));
  };

  it('두 개씩 품는 정의가 깊게 이어져 배치가 기하급수로 불어나도 형상이 있는 배치는 배치 수로 멈추지 않는다(528차)', () => {
    // D0 ⊃ 2×D1 ⊃ … ⊃ 2×D18(삼각형) → 배치 2^19 ≈ 52만(끝 정의의 삼각형 2^18개) — 낮춘 한도 5만의 열 배, 나무 노드 한도 50만을 겨우 넘는다
    const t0 = performance.now();
    const progress: number[] = [];
    const parts = buildSceneParts(deepDefs(19, true, true), new Map(), 1, { maxPlacements: 50_000, outline: true, onProgress: (f) => progress.push(f) });
    expect(performance.now() - t0).toBeLessThan(10_000);
    expect([parts.stats.placements, parts.stats.triangles, parts.limited, parts.warnings]).toEqual([2 ** 19 + 1, 2 ** 18 + 1, undefined, []]);
    // 나무는 노드 한도(504차부터 50만)에서 단계 단위로 잘린다
    expect(parts.tree!.count).toBeLessThanOrEqual(MAX_TREE_NODES);
    expect(parts.tree!.unlisted).toBe(true);
    expect(progress.length).toBeGreaterThan(3);
    expect(progress.every((f) => f >= 0 && f <= 1)).toBe(true);
  });

  it('621차: 나무의 노드 한도를 넘는 단계는 짓지 않는다. 찾는 정의의 수가 품은 수의 곱이 아니라 합과 한도에 비례한다', () => {
    const wide = (n: number) => readModelDat(modelDat({ definitions: [{ name: 'A', entities: entities(50, { components: Array.from({ length: n }, (_, i) => instance(100 + i, 51, IDENTITY13)) }) }, { name: 'B', entities: entities(51, {}) }], root: entities(undefined, { components: Array.from({ length: n }, (_, i) => instance(100 + i, 50, IDENTITY13)) }) }));
    const reads = (n: number): [number, unknown] => { const model = wide(n); const get = vi.spyOn(model.definitions, 'get'); const { tree } = buildSceneParts(model, new Map(), 1, { outline: true, maxTreeNodes: 200, maxPlacements: 200 }); return [get.mock.calls.length, [tree!.count, tree!.unlisted, tree!.flags.every((f) => f & 2)]]; };
    const [[few, a], [many, b]] = [reads(50), reads(150)];
    expect([a, b, many < 4 * few]).toEqual([[50, true, true], [150, true, true], true]);
  });

  it('548차: 배치 한도에서 멈춰 놓지 못한 노드의 크기도 윗단계 배율을 따르고(전에는 제 배율만 — 두 배 늘린 그룹 안 상자가 절반), 비스듬한 것이 든 어림은 어림으로 적는다', () => {
    const sheet = (id: number): Uint8Array =>
      entities(id, {
        vertices: [vertex(1, 0, 0, 0), vertex(2, 10, 0, 0), vertex(3, 0, 20, 0)],
        edges: [edge(4, 1, 2), edge(5, 2, 3), edge(6, 3, 1)],
        faces: [face(7, [0, 0, 1, 0], [[[4, true], [5, true], [6, true]]])],
      });
    const c = Math.SQRT1_2;
    const at = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];
    const model = readModelDat(modelDat({
      definitions: [
        { name: '빈 것', entities: entities(50, {}) },
        { name: '세모', entities: sheet(51) },
        { name: '돌린 것', entities: entities(52, { components: [instance(8, 51, [c, -c, 0, c, c, 0, 0, 0, 1, 0, 0, 0, 1])] }) },
        { name: '묶음', entities: entities(53, { components: [instance(20, 51, at(0)), ...[1, 2, 3, 4].map((i) => instance(20 + i, 50, at(i))), instance(30, 51, at(50)), instance(31, 52, at(90))] }) },
      ],
      root: entities(undefined, { components: [instance(40, 53, [2, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1])] }),
    }));
    const read = (maxPlacements?: number): { limited?: boolean; rows: [string, number[], boolean][] } => {
      const p = buildSceneParts(model, new Map(), 1, { outline: true, maxPlacements });
      const loose = [...(p.treeInfo!.looseNodes ?? [])];
      const rows = [...p.tree!.parent].map((_, i): [string, number[], boolean] => [p.tree!.definitionNames[p.tree!.definition[i]!]!, [...p.treeInfo!.size.subarray(3 * i, 3 * i + 2)].map((v) => Math.round(v * 100) / 100), loose.includes(i)]);
      return { limited: p.limited, rows: rows.filter(([name]) => name !== '빈 것') };
    };
    const all = read();
    expect(all.limited).toBeUndefined();
    expect(all.rows.filter(([name]) => name !== '돌린 것' && name !== '묶음')).toEqual([['세모', [20, 20], false], ['세모', [20, 20], false], expect.anything()]);
    const cut = read(3);
    expect(cut.limited).toBe(true);
    expect(cut.rows).toEqual(all.rows);
    // 멈춘 장면은 빠진 것이 있어 정점으로 세지 않는다(축 0 → 「≈」 어림값)
    const p = buildSceneParts(model, new Map(), 1, { outline: true, maxPlacements: 3 });
    expect([p.treeInfo!.looseNodes!.length, [...p.treeInfo!.looseAxes!].every((v) => v === 0)]).toEqual([2, true]);
  });

  it('형상 없는 정의가 두 개씩 품으며 깊게 이어지면(배치 2^40) 형상 없는 배치가 한도만큼 이어진 데서 멈추고 알린다', () => {
    // D0 ⊃ 2×D1 ⊃ … ⊃ 2×D39(빈 정의) → 배치 2^40 — 멈추지 않으면 끝나지 않는다. 그 뒤 표시 삼각형은 멈춘 뒤라 빠진다(예전과 같음)
    const t0 = performance.now();
    const progress: number[] = [];
    const parts = buildSceneParts(deepDefs(40, false, true), new Map(), 1, { maxPlacements: 50_000, outline: true, onProgress: (f) => progress.push(f) });
    expect(performance.now() - t0).toBeLessThan(10_000);
    expect([parts.stats.placements, parts.stats.triangles, parts.limited]).toEqual([50_000, 0, true]);
    expect(parts.warnings.filter((w) => w.includes('인스턴스 배치가 너무 많아'))).toEqual([
      '인스턴스 배치가 너무 많아(50,000번 한도) 일부만 그렸습니다 — 서로를 여러 번 품는 컴포넌트 정의가 있을 수 있습니다',
    ]);
    expect(progress.every((f) => f >= 0 && f <= 1)).toBe(true);
  });
});

describe('DEFLATE 잘림', () => {
  const data = new Uint8Array(120_000);
  for (let i = 0; i < data.length; i++) data[i] = (i * 31 + (i >> 7)) & 0xff;
  const z = new Uint8Array(deflateRawSync(data, { level: 9 }));

  it('잘린 흐름은 끝없이 돌지 않고 바로 오류', () => {
    const t0 = performance.now();
    for (const f of [0.1, 0.5, 0.95]) expect(() => inflateRaw(z.subarray(0, Math.floor(z.length * f)), data.length)).toThrow();
    expect(performance.now() - t0).toBeLessThan(2000);
  });

  it('앞부분만 풀기: 돌려준 부분은 원본 앞부분과 같다', () => {
    for (const f of [0.3, 0.7]) {
      const r = inflateRawPartial(z.subarray(0, Math.floor(z.length * f)), data.length);
      expect(r.complete).toBe(false);
      expect(r.data.length).toBeGreaterThan(0);
      expect(r.data).toEqual(data.subarray(0, r.data.length));
    }
    const whole = inflateRawPartial(z, data.length);
    expect(whole.complete).toBe(true);
    expect(whole.data).toEqual(data);
  });
});
