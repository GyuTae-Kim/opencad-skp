/**
 * 449차(STEP 429차에서 온 꼴 — 조립 깊이 상한 아래 부품의 PMI가 원점에 그려졌다, 가드).
 * src/scene.ts는 인스턴스를 MAX_DEPTH(64)겹까지만 펼친다. 상한 아래 정의의 치수·글(지시선)·단면 평면이
 * 배치를 잃고 원점(정의 로컬 자리)에 그려지거나, 경고 셈 없이 빠지면 안 된다.
 * 정의 65겹 사슬(자기 품기 아님 — 겹마다 x로 10씩 옮김)의 맨 끝 정의에 면 하나·치수 하나·글 하나·단면 평면 하나를 두고 센다:
 * - 64겹(상한 안, 대조): 맨 끝 면·주석이 모두 제자리(x ≥ 640)에 그려지고 「너무 깊은」 경고가 없다.
 * - 65겹: 맨 끝 면·주석은 그리지 않고(원점 자리 0), 그 자리는 본 그리기 길의 경고 셈 「… 너무 깊은 인스턴스 1개 …」에 든다.
 *   모델 트리 마디도 64겹까지만이고(맨 끝 마디 없음) 그 빠짐은 같은 경고가 알린다.
 */
import { describe, expect, it } from 'vitest';
import type { SkpMaterialInfo } from '../../src/materials';
import { readModelDat, type SkpDimension, type SkpSectionPlane, type SkpText } from '../../src/model';
import { buildSceneParts, type SceneParts } from '../../src/scene';
import { edge, entities, face, instance, modelDat, vertex } from '../build';

const NO_MATS = new Map<string, SkpMaterialInfo>();

/** x로 dx 옮기는 배치(3×3 + 옮김 + 배율) */
const move = (dx: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, dx, 0, 0, 1];

/** 정점 4·모서리 4·면 1(z = 0 위 10×10 네모) */
function quad(id: number): { vertices: Uint8Array[]; edges: Uint8Array[]; faces: Uint8Array[] } {
  const P: [number, number, number][] = [
    [0, 0, 0],
    [10, 0, 0],
    [10, 10, 0],
    [0, 10, 0],
  ];
  return {
    vertices: P.map((p, i) => vertex(id + i, ...p)),
    edges: [0, 1, 2, 3].map((i) => edge(id + 4 + i, id + i, id + ((i + 1) % 4))),
    faces: [face(id + 8, [0, 0, 1, 0], [[0, 1, 2, 3].map((i) => [id + 4 + i, false] as [number, boolean])])],
  };
}

const texts: SkpText[] = [{ flags: 0, text: '가', point: [1, 2, 0], leaderType: 'pushpin', leader: [3, 4, 0], arrow: 'closed' }];
const dims: SkpDimension[] = [{ kind: 'linear', text: '', flags: 0, start: [0, 0, 0], end: [4, 0, 0], offset: [0, 2, 0], measureAxis: [1, 0, 0], normal: [0, 0, 1], arrow: 'closed' }];
const sections: SkpSectionPlane[] = [{ flags: 0, plane: [1, 0, 0, -1], name: '단면', symbol: 'A', active: false }];

/** 정의 n겹 사슬(뿌리 배치 하나 + 겹마다 배치 하나, 모두 x로 10) — 맨 끝 정의(깊이 n)에 면·글·치수·단면 평면 */
function scene(n: number, outline: boolean): SceneParts {
  const defs: { name: string; entities: Uint8Array }[] = [];
  for (let i = 0; i < n; i++) {
    const id = 1000 + i;
    const body = i === n - 1 ? quad(5000) : { components: [instance(3000 + i, id + 1, move(10))] };
    defs.push({ name: `사슬 ${i}`, entities: entities(id, body) });
  }
  const m = readModelDat(modelDat({ definitions: defs, root: entities(undefined, { components: [instance(13, 1000, move(10))] }) }));
  const last = m.definitions.get(1000 + n - 1)!.entities;
  last.texts = texts;
  last.dimensions = dims;
  last.sections = sections;
  return buildSceneParts(m, NO_MATS, 1, { outline });
}

/** 값 안의 세 수 배열(자리·방향)의 x 가운데 가장 큰 것 — 제자리면 640 이상, 원점 자리면 10 아래 */
function maxX(v: unknown): number {
  let best = -Infinity;
  const walk = (x: unknown): void => {
    if (x === null || typeof x !== 'object') return;
    if ((Array.isArray(x) || ArrayBuffer.isView(x)) && (x as ArrayLike<unknown>).length === 3) {
      const a = Array.from(x as ArrayLike<unknown>);
      if (a.every((k) => typeof k === 'number')) best = Math.max(best, a[0] as number);
      return;
    }
    for (const k of Object.values(x as Record<string, unknown>)) walk(k);
  };
  walk(v);
  return best;
}

const DEEP = '자기 자신을 품거나 너무 깊은 인스턴스 1개를 건너뛰었습니다';
const deepWarnings = (p: SceneParts): string[] => p.warnings.filter((w) => w.includes('너무 깊은'));
const nodeCount = (p: SceneParts): number => p.tree?.depth.length ?? 0;

describe('449차: 인스턴스 깊이 상한(64) 아래의 치수·글·단면 평면', () => {
  it('64겹(상한 안 — 대조): 맨 끝 면·글·치수·단면 평면이 제자리에 그려지고 「너무 깊은」 경고가 없다', () => {
    for (const outline of [false, true]) {
      const p = scene(64, outline);
      expect(p.stats.triangles, `${outline}`).toBe(2);
      expect(p.texts?.length, `${outline}`).toBe(1);
      expect(p.dimensions?.length, `${outline}`).toBe(1);
      expect(p.sectionPlanes?.length, `${outline}`).toBe(1);
      expect(maxX(p.texts), `${outline}`).toBeGreaterThanOrEqual(640);
      expect(maxX(p.dimensions), `${outline}`).toBeGreaterThanOrEqual(640);
      expect(deepWarnings(p), `${outline}`).toEqual([]);
    }
  });

  it('65겹: 맨 끝 면·주석은 원점 자리에 그리지 않고 빠지며, 그 빠짐은 경고 셈 하나에 든다(나무 마디도 64겹까지 — 같은 경고)', () => {
    for (const outline of [false, true]) {
      const p = scene(65, outline);
      const items = [...(p.texts ?? []), ...(p.dimensions ?? [])];
      // 첫 셈: 원점(로컬) 자리로 그려진 주석 수 · 장면에 들어간 맨 끝 주석 수(단면 평면 포함)
      expect(items.filter((o) => maxX(o) < 100).length, `${outline}`).toBe(0);
      expect(items.length + (p.sectionPlanes?.length ?? 0), `${outline}`).toBe(0);
      expect(p.stats.triangles, `${outline}`).toBe(0);
      // 빠진 맨 끝 정의는 본 그리기 길의 셈(cycles)에 하나로 든다
      expect(deepWarnings(p), `${outline}`).toEqual([DEEP]);
    }
    // 나무: 65겹은 64겹과 마디 수가 같다(맨 끝 마디 없음) — 줄어든 그 하나는 위 경고가 알린다
    const ok = scene(64, true);
    const deep = scene(65, true);
    expect(nodeCount(ok)).toBeGreaterThan(0);
    expect(nodeCount(deep)).toBe(nodeCount(ok));
    expect(deepWarnings(deep)).toEqual([DEEP]);
  });
});
