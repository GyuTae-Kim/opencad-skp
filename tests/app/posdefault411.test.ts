/**
 * 411차(작업자가 고름 — 410차 꼴의 나머지: 길이가 정확해야 하는 읽기 도우미의 undefined를 원점 같은 그림 위치 기본값으로 바꾸는 줄).
 * 410차 정적 가드(guidepoint410 — 도우미와 같은 줄의 `?? 수`)는 src 전체에서 0을 지킨다. 그 밖 꼴(값을 변수·칸에 받은 뒤
 * 다른 줄에서 `?? [0, 0, 0]`·`|| [0, 0, 0]`)까지 넓혀 세니, 파일에서 읽은 그림 위치를 말없이 원점으로 바꾸는 줄은 0이었다
 * (치수·문자 점 placePoint는 「점 칸이 없는 치수가 정상 형식인지」 저장소 안 근거가 없어 결정·판정 거리 — 허용 목록에 까닭과 함께 둔다).
 * 그래서 고치지 않고 이 가드로 굳힌다: src에서 `??`·`||` 바로 뒤 수 배열 기본값을 두는 줄은 아래 허용 목록(까닭 있음)뿐이어야 한다.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../../src', import.meta.url));

/** `??`·`||` 바로 뒤 수 배열(원점 [0, 0, 0]·축 [0, 0, 1]·범위 [-1e30, 1e30] 꼴) */
const ARRAY_DEFAULT = /(\?\?|\|\|)\s*\[\s*-?\d/;

/** 허용(src 안 파일 · 그 줄에 든 글 · 까닭) — 파일에서 읽은 그림 위치가 아니거나 판정 거리인 것만 */
const ALLOW: [file: string, piece: string, why: string][] = [
  ['vffannot.ts', 'raw?.stored ?? [0, 0, 0]', '치수·문자 점(placePoint): 점 칸이 없는 치수가 정상 형식인지 저장소 안 근거 없음 — 결정·판정 거리(411차)'],
  ['mfcmodel.ts', 'outerNormal(c.pos, f.loops[0]!) ?? [0, 0, 0]', '다시 셈한 면 법선 — 넓이 없는 고리의 법선 대체값(위치 아님)'],
  ['scene-annotations.ts', 'unit(cross(cross(d, axis), d)) ?? [0, 0, 1]', '계산한 방향을 단위 벡터로 만들 수 없을 때의 대체값(위치 아님)'],
  ['app/faces.ts', 'l.origin ?? [0, 0, 0]', '선 묶음의 원점 옮김 — 없으면 옮기지 않음(장면이 만든 값)'],
  // 633차
  ['convert/fit.ts', 'ask.notches![ks[0]!]!.n ?? [0, 0, 1]', '따낼 판의 두께의 쪽 — 주지 않으면 누운 판(위. 방향이지 위치가 아님)'],
  // 572차
  ['app/versusview.ts', 'if (!i || [0, 1, 2].some(', '점선 — 앞 선에 이어지는지(기본값이 아니라 조건)'],
  ['convert/versus.ts', 'const e = extra.get(x) ?? [0, 0];', '갈라진 줄의 근거 수 — 없으면 0(위치 아님)'],
  ['convert/versus.ts', 'const [m, n] = extra.get(x) ?? [0, 0];', '갈라진 줄의 근거 수 — 없으면 0(위치 아님)'],
  ['convert/versus.ts', '(sa.strong[0]?.p ?? [0, 0])', '윤곽의 가운데에서 잰 가장 먼 자리 — 견줄 자리가 없으면 가운데(둥근 판인지만 가름)'],
  // 561차
  ['app/printscale.ts', 'm.origin ?? [0, 0, 0]', '그물·선 묶음의 원점 옮김 — 없으면 옮기지 않음(장면이 만든 값)'],
  // 589차
  ['app/apartmesh.ts', '= o ?? [0, 0, 0];', '그물의 원점 옮김 — 없으면 옮기지 않음(장면이 만든 값)'],
  ['app/apartview.ts', 'this.held[0]?.box.min ?? [0, 0, 0]', '셈의 기준점 — 부품이 하나도 없으면 쓰이지 않음(위치 아님)'],
  ['app/apartview.ts', 'sets[0]?.e.origin ?? [0, 0, 0]', '강조 선의 원점 옮김 — 없으면 옮기지 않음(장면이 만든 값)'],
  // 562차
  ['comparenotes.ts', 'd.offset ?? [0, 0, 0]', '치수선이 잰 점에서 떨어진 만큼 — 없으면 떨어지지 않음(두 판을 같은 셈으로 읽어 견줌, 위치 아님)'],
  ['comparenotes.ts', 'g.direction ?? [1, 0, 0]', '끝없는 보조선의 방향이 없을 때의 대체값(위치 아님 — 두 판이 같은 셈)'],
  ['convert/bend.ts', 'm.origin ?? [0, 0, 0]', '그물의 원점 옮김 — 없으면 옮기지 않음(장면이 만든 값)'],
  ['convert/remesh.ts', 'at ?? [0, 1, 2].map(', '변을 나눈 점 — 정해 준 자리가 없으면 두 끝 사이를 셈(원점 아님)'],
  // 560차
  ['convert/cut.ts', 'w.src.origin ?? [0, 0, 0]', '선 묶음의 원점 옮김 — 없으면 옮기지 않음(장면이 만든 값)'],
  ['convert/remesh.ts', 'mesh.origin ?? [0, 0, 0]', '그물의 원점 옮김 — 〃'],
  ['app/skpwrite.ts', 'o.dir ?? [0, 0, 0]', 'SKP 쓰기: 앱이 만든 값의 빠진 선택 칸을 기본값으로 씀(읽기 아님)'],
  ['app/skpwrite.ts', 't.leader ?? [0, 0, 0]', 'SKP 쓰기: 끌어선 칸 기본값(읽기 아님)'],
  ['app/skpwrite.ts', 'd.normal ?? [0, 0, 1]', 'SKP 쓰기: 치수 법선 기본값(읽기 아님)'],
  ['app/skpwrite.ts', 'd.xaxis ?? [1, 0, 0]', 'SKP 쓰기: 치수 x축 기본값(읽기 아님)'],
  ['app/skpwrite.ts', 'g.range ?? [-1e30, 1e30]', 'SKP 쓰기: 끝없는 보조선 범위(읽기 아님)'],
  ['app/skpwrite.ts', 'g.anchor ?? [0, 0, 0]', 'SKP 쓰기: 기준점 없음 표시와 함께 쓰는 자리 채움(읽기 아님)'],
];

function sources(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (p.endsWith('.ts')) out.set(p.slice(SRC.length + 1), readFileSync(p, 'utf8').split('\n'));
    }
  };
  walk(SRC);
  return out;
}

describe('411차 그림 위치 기본값(원점) 줄 — 410차 가드 밖 꼴', () => {
  const src = sources();

  it('src를 훑는다(파일 50개 넘음)', () => {
    expect(src.size).toBeGreaterThan(50);
  });

  it('`??`·`||` 바로 뒤 수 배열 기본값 줄은 허용 목록뿐 — 파일 값을 원점으로 바꾸는 새 줄 0', () => {
    const extra: string[] = [];
    for (const [file, lines] of src) {
      lines.forEach((l, i) => {
        if (!ARRAY_DEFAULT.test(l)) return;
        if (ALLOW.some(([f, piece]) => f === file && l.includes(piece))) return;
        extra.push(`${file}:${i + 1}: ${l.trim()}`);
      });
    }
    expect(extra).toEqual([]);
  });

  it('허용 목록 낱낱이 지금도 꼭 한 줄에 걸린다(묵은 허용 0)', () => {
    for (const [file, piece, why] of ALLOW) {
      const lines = src.get(file) ?? [];
      const n = lines.filter((l) => ARRAY_DEFAULT.test(l) && l.includes(piece)).length;
      expect(n, `${file} · ${piece} · ${why}`).toBe(1);
    }
  });

  it('가드 꼴이 두 걸음·`||` 꼴을 잡고, 수 하나 기본값(410차 가드 몫)·이름 배열은 잡지 않는다', () => {
    expect(ARRAY_DEFAULT.test('  set(raw?.stored ?? [0, 0, 0]);')).toBe(true);
    expect(ARRAY_DEFAULT.test('  const p = stored || [0, 0, 0];')).toBe(true);
    expect(ARRAY_DEFAULT.test('  const r = g.range ?? [-1e30, 1e30];')).toBe(true);
    expect(ARRAY_DEFAULT.test('  const k = r.i32Exact(n) ?? 0;')).toBe(false);
    expect(ARRAY_DEFAULT.test('  const p = q ?? [x, y, z];')).toBe(false);
  });
});
