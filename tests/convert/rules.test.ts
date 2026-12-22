/**
 * SKP STL 변환 쪽의 순수 규칙(src/convert/rules.ts)과 ZIP 쓰기(src/convert/zip.ts — STEP 변환 쪽과 같은 꼴):
 * 설정 고르기·저장 이름(앱 그림 저장과 같은 다듬기)·ZIP 안 이름·결과 줄 요약(단위 mm·모형 단위), 실패 안내(앱 열기와 같은 글 — 해석 오류는 openBlob의
 * 「"이름" 파일을 열지 못했습니다」 + 까닭, 527차부터 크기로 거르지 않음), 쓴 ZIP을 앱의 ZIP 읽개(src/zip.ts)로 다시 읽기.
 */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { plainText } from '../../src/app/filetext';
import * as rules from '../../src/convert/rules';
import {
  DEFAULT_TARGET,
  LOAD_FAILED_HINT,
  MakerGone,
  meshFailure,
  MeshRefused,
  meshSummary,
  meshTarget,
  NO_FACES,
  noFacesFailure,
  noticeFailure,
  outputName,
  ZIP_TOO_LARGE,
  zipEntryNames,
  zipFileName,
} from '../../src/convert/rules';
import { buildZip } from '../../src/convert/zip';
import { readZipDirectory, readZipItem } from '../../src/zip';

const ROOT = join(__dirname, '../..');
const APP = readFileSync(join(ROOT, 'src/app/app.ts'), 'utf8');
const PAGE = readFileSync(join(ROOT, 'src/convert/page.ts'), 'utf8');

describe('설정·이름·결과 줄', () => {
  it('설정 고르기: 모르는 값은 처음 값(STL) — 곡면 품질 고르기는 없다(SketchUp 면은 이미 평면 다각형)', () => {
    expect(DEFAULT_TARGET).toEqual({ format: 'stl' });
    expect(meshTarget(undefined)).toEqual(DEFAULT_TARGET);
    expect(meshTarget('obj')).toEqual({ format: 'obj' });
    expect(meshTarget('glb')).toEqual({ format: 'glb' });
    expect(meshTarget('ply')).toEqual(DEFAULT_TARGET);
  });

  it('저장 이름: 끝 확장자를 떼고 .stl·.obj, 경로는 끝 이름만, 바꿀 글자·예약 이름·빈 줄기는 앱 그림 저장과 같게', () => {
    expect(outputName('house.skp', 'stl')).toBe('house.stl');
    expect(outputName('House.SKP', 'obj')).toBe('House.obj');
    expect(outputName('C:\\work\\집 1.skp', 'stl')).toBe('집 1.stl');
    expect(outputName('a/b/c.v2.skp', 'stl')).toBe('c.v2.stl');
    expect(outputName('a<b>.skp', 'stl')).toBe('a_b_.stl');
    expect(outputName('con.skp', 'stl')).toBe('con_.stl');
    expect(outputName('.skp', 'stl')).toBe('model.stl');
    expect(outputName('model', 'obj')).toBe('model.obj');
    expect(outputName('집 1.skp', 'glb')).toBe('집 1.glb');
  });

  it('ZIP 안 이름: 같은 이름(대소문자 무시)은 「이름(2)」, 경로 나눔·제어 글자는 _, 묶음 이름은 형식', () => {
    expect(zipEntryNames(['a.stl', 'A.stl', 'a.stl', 'b/c.stl', 'd\u0001.stl'])).toEqual(['a.stl', 'A(2).stl', 'a(3).stl', 'b_c.stl', 'd_.stl']);
    expect(zipFileName({ format: 'stl' })).toBe('SKP-STL.zip');
    expect(zipFileName({ format: 'obj' })).toBe('SKP-OBJ.zip');
    expect(zipFileName({ format: 'glb' })).toBe('SKP-GLB.zip');
  });

  it('결과 줄 요약: 좌표는 늘 mm, 모형 단위 설정이 있으면 덧붙인다(인치는 in — 앱 정보 탭과 같은 꼴)', () => {
    expect(meshSummary({ triangles: 1234 })).toBe('삼각형 1,234 · 단위 mm');
    expect(meshSummary({ triangles: 12, modelUnit: 'cm' })).toBe('삼각형 12 · 단위 mm · 모형 단위 cm');
    expect(meshSummary({ triangles: 12, modelUnit: 'inch' })).toBe('삼각형 12 · 단위 mm · 모형 단위 in');
    expect(meshSummary({ triangles: 12, modelUnit: 'ft' })).toBe('삼각형 12 · 단위 mm · 모형 단위 ft');
    // 558차: GLB는 규격대로 m
    expect(meshSummary({ triangles: 12, modelUnit: 'cm', name: 'a.glb' })).toBe('삼각형 12 · 단위 m · 모형 단위 cm');
    expect(meshSummary({ triangles: 12, name: 'a.glb.obj' })).toBe('삼각형 12 · 단위 mm');
  });
});

describe('실패 안내(앱 열기와 같은 글)', () => {
  it('527차: 넣기 전에 크기로 거르지 않는다 — 앱 openFile처럼(전에는 1.5 GiB 넘으면 「파일이 너무 큽니다」로 변환기에 넘기지 않음. 사용자 정책 2026-11-02 — 크기로 거절하지 않고 기기가 못 잡으면 메모리 글)', () => {
    expect('admitFile' in rules).toBe(false);
    expect(PAGE).not.toMatch(/\badmit:/);
    expect(APP).not.toMatch(/mix`[^`]*파일이 너무 큽니다`/);
    expect(APP).not.toContain('MAX_FILE_BYTES');
  });

  it('해석 오류: 앱 openBlob과 같은 「"이름" 파일을 열지 못했습니다」 + 까닭(errorParts — 날 영어는 lang="en" 조각), 조각·워커 스크립트를 받지 못하면 다시 받으라는 안내', () => {
    const f = meshFailure(new Error('객체가 너무 깊게 겹쳤습니다'), '집.skp');
    expect([plainText(f.title), plainText(f.text), f.kind, f.opened]).toEqual(['"집.skp" 파일을 열지 못했습니다', '객체가 너무 깊게 겹쳤습니다', 'parse_error', false]);
    expect(APP).toContain('mix`"${fileText(name)}" 파일을 열지 못했습니다`');
    expect(meshFailure(new Error('Offset is outside the bounds of the DataView'), 'a.skp').text).toEqual([{ file: 'Offset is outside the bounds of the DataView', ui: true, lang: 'en' }]);
    for (const e of [new MakerGone(new TypeError('Failed to fetch dynamically imported module')), new Error('Importing a module script failed (parse worker)')])
      expect(plainText(meshFailure(e, 'a.skp').text)).toBe(LOAD_FAILED_HINT);
  });

  it('워커 알림(옛 판·그릴 것 없음)은 그대로 안내로(열기 실패), 보이는 면이 없으면 「바꿀 면이 없습니다」(열기는 됐다 — 앱도 연다)', () => {
    const n = { title: ['아직 읽지 못하는 판입니다: SketchUp 2 (2.0.0)'], text: ['…'] };
    expect(noticeFailure(n, 'unsupported')).toEqual({ title: n.title, text: n.text, opened: false, kind: 'unsupported' });
    expect(meshFailure(new MeshRefused(noFacesFailure()), 'a.skp')).toMatchObject({ title: [NO_FACES], opened: true, kind: 'empty' });
  });
});

describe('ZIP 쓰기(모두 ZIP으로 받기)', () => {
  it('쓴 ZIP을 앱의 ZIP 읽개로 다시 읽으면 이름(UTF-8)·바이트가 같다 — 줄어드는 항목은 deflate, 아닌 것은 저장', async () => {
    const stl = new Uint8Array(84 + 50 * 200);
    // 줄지 않는 바이트(무작위 — deflate가 더 커져 저장)
    const noise = new Uint8Array(randomBytes(4096));
    const blob = await buildZip([
      { name: '집.stl', data: stl },
      { name: 'noise.obj', data: noise },
      { name: 'empty.obj', data: new Uint8Array(0) },
    ]);
    expect(blob.type).toBe('application/zip');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const items = readZipDirectory(bytes)!;
    expect(items.map((e) => [e.name, e.method])).toEqual([
      ['집.stl', 8],
      ['noise.obj', 0],
      ['empty.obj', 0],
    ]);
    for (const [i, want] of [stl, noise, new Uint8Array(0)].entries()) expect(Buffer.from(readZipItem(bytes, items[i]!)).equals(Buffer.from(want))).toBe(true);
  });

  it('항목이 65,535개를 넘으면 ZIP_TOO_LARGE(만들기 전에)', async () => {
    const many = Array.from({ length: 0x10000 }, () => ({ name: 'a', data: new Uint8Array(0) }));
    await expect(buildZip(many)).rejects.toThrow(ZIP_TOO_LARGE);
  });
});
