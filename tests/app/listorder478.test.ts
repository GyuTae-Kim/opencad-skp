import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { tagRows } from '../../src/app/doc';
import { nameOrder } from '../../src/app/format';
import { readPages } from '../../src/app/pages';

/**
 * 478차 — README 348차 결정 거리 「장면·태그 목록을 파일 차례 대신 이름 차례로 세울지」를 SketchUp 근거로 풂.
 * - 태그: SketchUp 태그 패널은 만든 차례로 늘어서고, 이름 차례는 Name 머리를 누를 때만
 *   (도움말 「Controlling Visibility with Tags」 — Name 머리를 누르면 이름 차례, 포럼 — 기본은 만든 차례).
 * - 장면: 사용자가 Move Scene Up/Down·Move Left/Right로 정해 모형에 저장한 차례(도움말 「Creating Scenes」).
 * 이 앱도 둘 다 파일 차례 그대로다(지금 동작과 같음) — 이름 차례로 다시 세우지 않음을 가드로 굳힌다.
 */
const NAMES = ['Z벽', 'a지붕', '10층', 'B가구', '9층'];

const LISTS: Array<[string, () => string[]]> = [
  [
    '태그 목록 tagRows(meta.tagStats)',
    () => tagRows({ meshes: [], lines: [], meta: { tagStats: NAMES.map((name) => ({ name })) } } as unknown as Scene3d).map((r) => r.name),
  ],
  ['장면 목록 readPages(meta.pages)', () => readPages({ pages: NAMES.map((name) => ({ name })) }).map((p) => p.name)],
];

describe('478차 장면·태그 목록 차례 = 파일 차례(SketchUp 기본과 같음)', () => {
  it('넣은 이름은 이름 차례가 아니다(가드가 뜻이 있음)', () => {
    expect([...NAMES].sort(nameOrder)).not.toEqual(NAMES);
  });

  it.each(LISTS)('%s — 파일 차례 그대로', (_label, list) => {
    expect(list()).toEqual(NAMES);
  });
});
