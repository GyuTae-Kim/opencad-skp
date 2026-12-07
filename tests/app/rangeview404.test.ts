/**
 * 404차(365차 진행 기록·398차 README 남은 일 (3)이 남긴 「범위 보기 쥠 세기」 — 작업자가 고름): 범위 읽기(src/range.ts SourceItems)는 작은 항목을
 * 256 KiB 덩이(WINDOW)의 보기(subarray)로 낸다(range·planned → region). 받는 쪽이 그 보기를 문서가 사는 동안 쥐면 항목 몇 KB에 덩이 통째가 남는다.
 * SKP 판정(404차 — 받는 길마다 셈, 쥐는 길 0이라 고친 것 0):
 *   content → readZipItem(저장 data.slice·DEFLATE inflateRaw — 새 버퍼; 그림·재질·스타일 항목) ·
 *   region → readPackageModel(readZipItem·readZipItemPartial 사본 — releaseFile은 버퍼 전체를 보는 바이트만 떼어 놓아 덩이 보기는 건드리지 않음) ·
 *   region → 내장 풀기(zipItemData 보기를 곧 풀어 새 버퍼) · data → 블록마다 src.read가 주는 새 배열. SourceItems를 만드는 곳은 index.ts(skpFileToScene) 하나.
 *   해석 결과 전체의 남는 바이트 0은 slack365가 지킨다(예제 파일 하나) — 이 시험은 받는 길마다 덩이 보기를 실제로 받는 꼴로 지킨다.
 * (가) 한 덩이에 든 작은 항목들(저장 셋·DEFLATE 셋)을 계획 읽기·하나씩 읽기로 받는 길 셋(content·region → readZipItem·region → readZipItemPartial)에서
 *     꺼내면 원래 값이고, 내는 배열은 제 버퍼를 꼭 맞게 쥔다 — region이 낸 바이트는 덩이의 보기(받는 쪽이 복사해야 하는 까닭)이고 파일 읽기는 1번.
 * (나) SourceItems를 쓰는 src 파일은 index.ts 하나이고, 거기서 부르는 메서드는 content·data·plan·region 넷뿐이다.
 *     새 받는 길이 생기면 그 길이 덩이 보기를 복사하는지 판정하고 (가)에 더한 뒤 이 목록을 고친다.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bytesSource, readSourceDirectory, SourceItems, WINDOW } from '../../src/range';
import { readZipItem, readZipItemPartial, type ZipItem } from '../../src/zip';
import { zip } from '../build';

/** 작은 항목 여섯(3~5.5 KB — 저장·DEFLATE 번갈아). 값은 되풀이 꼴이라 DEFLATE가 실제로 줄인다 */
const ENTRIES = Array.from({ length: 6 }, (_, i) => ({
  name: `items/part${i}.bin`,
  data: new Uint8Array(3000 + i * 500).map((_, k) => (k * (i + 3)) % 251),
  deflate: i % 2 === 1,
}));

/** 배열이 제 버퍼를 꼭 맞게 쥐는지(덩이 보기가 아님) */
const fits = (a: Uint8Array): boolean => a.byteOffset === 0 && a.byteLength === a.buffer.byteLength;

async function opened(): Promise<{ file: Uint8Array; list: ZipItem[]; src: ReturnType<typeof bytesSource> }> {
  const file = zip(ENTRIES);
  const src = bytesSource(file);
  const dir = await readSourceDirectory(src);
  if (!dir) throw new Error('ZIP 목록을 읽지 못함');
  const list = ENTRIES.map((e) => dir.find((d) => d.name === e.name)!);
  return { file, list, src };
}

describe('404차 범위 읽기 덩이 보기를 받는 쪽이 쥐지 않는다(365차 범위 보기 쥠 세기)', () => {
  const cases = [
    ['계획 읽기(plan → planned)', true],
    ['하나씩 읽기(range)', false],
  ] as const;

  it.each(cases)('(가) %s — 받는 길 셋에서 꺼낸 항목은 제 버퍼를 꼭 맞게 쥔다', async (_what, planned) => {
    const { file, list, src } = await opened();
    expect(file.length, '항목이 모두 한 덩이 안').toBeLessThan(WINDOW);
    expect(list.map((m) => m.method)).toEqual(ENTRIES.map((e) => (e.deflate ? 8 : 0)));
    const bad: string[] = [];
    for (const how of ['content', 'readZipItem', 'readZipItemPartial'] as const) {
      const items = new SourceItems(src);
      if (planned) items.plan(list);
      let views = 0;
      for (const [i, item] of list.entries()) {
        let got: Uint8Array;
        if (how === 'content') got = await items.content(item);
        else {
          const r = await items.region(item);
          if (r.bytes.byteLength < r.bytes.buffer.byteLength) views++;
          got = how === 'readZipItem' ? readZipItem(r.bytes, r.item) : readZipItemPartial(r.bytes, r.item).data;
        }
        expect(got, `${how} ${item.name}`).toEqual(ENTRIES[i]!.data);
        if (!fits(got)) bad.push(`${how} ${item.name}(${ENTRIES[i]!.deflate ? 'DEFLATE' : '저장'}): 배열 ${got.byteLength} B · 버퍼 ${got.buffer.byteLength} B`);
      }
      // 모두 한 덩이에서 냈다(파일 읽기 1번) — region이 낸 바이트는 그 덩이의 보기였다
      expect(items.reads, how).toBe(1);
      if (how !== 'content') expect(views, `${how} — region이 덩이 보기를 냄`).toBe(list.length);
    }
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('(나) SourceItems를 쓰는 src 파일은 index.ts 하나, 부르는 메서드는 content·data·plan·region', () => {
    const root = fileURLToPath(new URL('../../src/', import.meta.url));
    const files: string[] = [];
    const walk = (d: string): void => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.ts')) files.push(p);
      }
    };
    walk(root);
    const users = files
      .filter((f) => !f.endsWith(`${join('src', 'range.ts')}`) && /\bSourceItems\b/.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(root.length).replace(/\\/g, '/'));
    expect(users).toEqual(['index.ts']);
    const text = readFileSync(join(root, 'index.ts'), 'utf8');
    const calls = [...new Set([...text.matchAll(/(?<![.\w])items\.(\w+)\(/g)].map((m) => m[1]))].sort();
    expect(calls).toEqual(['content', 'data', 'plan', 'region']);
  });
});
