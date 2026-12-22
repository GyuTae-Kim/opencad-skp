/**
 * 405차: 파일이 크기를 정하는 배열을 펼침 인자로 넘기는 자리(STEP 395차 꼴). 배열을 펼쳐 함수 인자로 넘기면(push·unshift·Math.max·
 * Math.min·String.fromCharCode의 펼침 인자, 그 함수들의 .apply) 인자 수가 엔진 한도(Safari 65,536 · V8 약 12~25만 — 호출 쌓기)를
 * 넘을 때 RangeError로 멈춘다.
 * src 셈(405차): 함수 호출 펼침 인자 약 90줄(대부분 3벡터 hypot·고정 DOM 줄) 가운데 위 다섯 함수 꼴은 13줄, 그 가운데 파일이 크기를
 * 정하고 한도가 없는 넷 — worker/attrlong.ts splitLongAttrs(한 사전의 긴 값 수) · app/doc.ts materialRows 대체 길(그물 이름 수) ·
 * scene.ts 숨긴 면 묶음 열쇠(한 정의의 재질×태그 쌍 수) · mfcmodel.ts 변 고르기 worst(한 변을 쓰는 면 수).
 * 고친 뒤: 고리로 하나씩 넣는다(값·차례 그대로). 나머지 아홉은 아래 허용 표(까닭과 함께) — 새 자리가 생기면 이 표가 잡는다.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Scene3d } from 'opencad-viewer3d/types';
import { describe, expect, it } from 'vitest';
import { materialRows } from '../../src/app/doc';
import { splitLongAttrs } from '../../src/worker/attrlong';

const ROOT = resolve(__dirname, '../..');
/** Safari(JavaScriptCore)의 함수 인자 수 한도 */
const SAFARI_ARGS = 65_536;

/** 시험 안에서만 Array.prototype.push에 Safari 인자 한도를 걸고, 끝나면(던져도) 되돌린다 */
function withSafariArgs<T>(fn: () => T): T {
  const real = Array.prototype.push;
  Array.prototype.push = function (this: unknown[], ...items: unknown[]): number {
    if (items.length > SAFARI_ARGS) throw new RangeError('Maximum call stack size exceeded.');
    return real.apply(this, items);
  };
  try {
    return fn();
  } finally {
    Array.prototype.push = real;
  }
}

describe('405차 — 파일 크기 배열의 펼침 인자', () => {
  it('splitLongAttrs(워커): 한 사전의 긴 값 25만 개(V8 한도도 넘음)도 멈추지 않고 자리·차례를 모두 남긴다', () => {
    const N = 250_000;
    const dict: Record<string, string> = {};
    for (let i = 0; i < N; i++) dict[`k${i}`] = 'ab';
    const out = splitLongAttrs([{ d: dict }] as unknown as Parameters<typeof splitLongAttrs>[0], 1, 1);
    expect(out?.refs).toHaveLength(N);
    expect(out?.refs[0]).toEqual({ i: 0, d: 'd', k: 'k0', at: 0, bytes: 2, chars: 2 });
    expect(out?.refs[N - 1]).toEqual({ i: 0, d: 'd', k: `k${N - 1}`, at: 2 * (N - 1), bytes: 2, chars: 2 });
    expect(out?.blob.size).toBe(2 * N);
    expect(dict.k0).toBe('a');
  });

  it('materialRows 대체 길(materialStats 없음): 그물 이름 7만 가지도 Safari 인자 한도에 걸리지 않고 같은 줄·차례', () => {
    const N = 70_000;
    const meshes = Array.from({ length: N }, (_, i) => ({ id: `m${i}`, name: `재질${i} · 태그`, color: [0.5, 0.5, 0.5, 1] }));
    const scene = { name: 'x', units: 'mm', meshes, lines: [], meta: {} } as unknown as Scene3d;
    const rows = withSafariArgs(() => materialRows(scene));
    expect(rows).toHaveLength(N);
    expect(rows[0]).toMatchObject({ name: '재질0', meshIds: ['m0'], faces: null, color: [0.5, 0.5, 0.5, 1] });
    expect(rows[N - 1]).toMatchObject({ name: `재질${N - 1}`, meshIds: [`m${N - 1}`] });
  });

  it('정적 가드: src의 push·unshift·Math.max·Math.min·fromCharCode 펼침 인자는 허용 표(크기가 작거나 한도가 있는 것)뿐', () => {
    /** [파일, 줄 조각, 까닭] */
    const ALLOWED: [string, string, string][] = [
      ['src/index.ts', 'warnings.push(...model.warnings)', '해석 경고는 Map<글, 수>로 거른 글 가짓수(model.ts·mfcmodel.ts)'],
      ['src/index.ts', 'warnings.push(...parts.warnings)', '장면 짓기 경고는 가짓수마다 한 줄'],
      ['src/app/infotab.ts', 'Math.max(...size)', '크기 3'],
      ['src/app/compareview.ts', 'Math.max(...all.max.map((m, i) => m - all.min[i]!))', '모형 상자의 세 변(561차)'],
      ['src/app/compareview.ts', 'out.push(...noteDetails(r, n, unit))', '주석·장면 한 줄의 세부 넷까지(562차)'],
      ['src/app/compareview.ts', 'legend.push(...parts.map(', '견주기 갈래 셋(562차)'],
      ['src/convert/bend.ts', 'Math.max(...t.map(([p, q]) => bow(p, q)))', '변 하나를 무늬마다 — 두 면까지(562차)'],
      ['src/convert/outline.ts', 'chords.length > 3 || Math.max(...chords) - Math.min(...chords)', '토막 셋 아래일 때만 셈(562차)'],
      ['src/convert/glbjob.ts', 'Math.max(...bmps.map((b) => b?.width ?? 0))', '거칠기·금속 그림 둘(559차)'],
      ['src/convert/glbjob.ts', 'Math.max(...bmps.map((b) => b?.height ?? 0))', '거칠기·금속 그림 둘(559차)'],
      ['src/convert/cut.ts', 'if (!split) out.push(...t)', '삼각형 하나의 꼭짓점 번호 셋(560차)'],
      ['src/convert/cut.ts', 'if (!split) out.push(...t)', '〃 — 두 단면의 이음매 메우기(562차)'],
      ['src/convert/cut.ts', 'Math.max(...s), lo = Math.min(...s)', '꼭짓점 셋이 평면의 어느 쪽인지(560차)'],
      ['src/convert/cut.ts', ' out.push(...c);', '삼각형 하나의 꼭짓점 번호 셋(560차)'],
      ['src/convert/cut.ts', '} else out.push(...c)', '〃'],
      ['src/convert/cut.ts', 'out.push(...line)', '선분 하나의 좌표 여섯(560차)'],
      ['src/convert/cut.ts', '(slice.tri as number[]).push(...tri)', '삼각형 하나의 꼭짓점 번호 셋(560차)'],
      ['src/convert/remesh.ts', 'this.nrm.push(...(l > 0', '법선 성분 셋(560차)'],
      ['src/app/measure.ts', 'Math.min(...rs.map((r) => r.bottom))', '화면 사각형 몇 개'],
      ['src/app/measure.ts', 'out.push(...coverRects(box, [menu.getBoundingClientRect()]))', '화면 사각형 몇 개'],
      ['src/app/measure.ts', 'rects.push(...covers())', '화면 사각형 몇 개'],
      ['src/app/skpwrite.ts', 'parts.push(...o.extra)', '내장 표본(sample.ts)만 씀'],
      ['src/app/skpwrite.ts', 'parts.push(...o.sections)', '내장 표본(sample.ts)만 씀'],
    ];
    const SPREAD = /\b(?:push|unshift|max|min|fromCharCode)\(\.\.\./;
    const APPLY = /\.(?:push|unshift|max|min|fromCharCode)\.apply\(/;
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.ts$/.test(name)) files.push(p);
      }
    };
    walk(join(ROOT, 'src'));
    const found: string[] = [];
    for (const f of files) {
      const rel = relative(ROOT, f).split('\\').join('/');
      for (const line of readFileSync(f, 'utf8').split('\n')) if (SPREAD.test(line) || APPLY.test(line)) found.push(`${rel} ${line.trim()}`);
    }
    const left = found.filter((l) => !ALLOWED.some(([f, s]) => l.startsWith(`${f} `) && l.includes(s)));
    expect(left, left.join('\n')).toEqual([]);
    expect(found).toHaveLength(ALLOWED.length);
    // 515차: 그림 저장의 라벨 줄 폭(exporter.ts drawLabels) — 라벨 글을 2,000자에서 자르지 않게 되어 줄 수가 파일 몫이라 고리로
    for (const gone of ['keys.push(...hiddenKeys)', 'rows.push(...map.values())', 'refs.push(...mine)', 'Math.max(...fs.map(', 'Math.max(...op.lines']) expect(found.filter((l) => l.includes(gone))).toEqual([]);
  });
});
