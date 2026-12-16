// @vitest-environment jsdom
/**
 * 속성 사전 값 2,000자 자름(500차 — 342차 판단 거리 「UTF-16 자리라 서로게이트 짝을 가를 수 있음」):
 * 화면 글(`attributeText`)이 2,000 UTF-16 자리에서 자르면, 그림 글자처럼 두 자리를 쓰는 글자(서로게이트 짝)가 1,999~2,000 자리에 걸칠 때
 * 짝 없는 앞 서로게이트 하나가 줄 글·도움말 끝(… 앞)에 남는다 — MDN String.isWellFormed 「does not contain any lone surrogates」의 어긋난 글
 * (화면에는 대체 글자 U+FFFD). 자름은 글자(코드 포인트) 경계에서 — 걸친 짝은 통째로 뺀다. 짝이 걸치지 않으면 예전처럼 2,000자 + ….
 * 해석 워커가 떼어 낸 긴 값(앞부분 2,001자)도 같은 화면 글 길을 지난다.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { splitLongAttrs } from '../../src/worker/attrlong';
import { attrSection } from '../../src/app/attrview';
import { ATTR_VALUE_CHARS, attributeDicts, attributeText } from '../../src/app/entity';
import { ATTR_LONG_CHARS } from '../../src/app/protocol';
import type { SkpAttrDictsMeta } from '../../src/meta';
import type { SkpDoc } from '../../src/app/doc';

const EMOJI = '\u{1F600}'; // 두 UTF-16 자리
const a = (n: number) => 'a'.repeat(n);
/** 짝 없는 서로게이트가 있는지(앞 서로게이트 뒤에 뒤 서로게이트가 없음·뒤 서로게이트 앞에 앞 서로게이트가 없음) */
const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

afterEach(() => {
  document.body.replaceChildren();
});

/** [이름, 값, 기대 화면 글] — 걸친 짝은 통째로 빼고, 그 밖(대조)은 예전 그대로 */
const CASES: Array<[string, string, string]> = [
  ['짝이 1,999~2,000 자리에 걸침 — 짝을 빼고 1,999자 + …', `${a(ATTR_VALUE_CHARS - 1)}${EMOJI}꼬리`, `${a(ATTR_VALUE_CHARS - 1)}…`],
  ['짝 둘이 이어져 둘째가 걸침 — 첫 짝은 남김', `${a(ATTR_VALUE_CHARS - 3)}${EMOJI}${EMOJI}꼬리`, `${a(ATTR_VALUE_CHARS - 3)}${EMOJI}…`],
  ['대조: 짝이 1,998~1,999 자리(자름 안) — 짝 그대로 2,000자 + …', `${a(ATTR_VALUE_CHARS - 2)}${EMOJI}꼬리`, `${a(ATTR_VALUE_CHARS - 2)}${EMOJI}…`],
  ['대조: 짝이 2,000~2,001 자리(자름 밖) — 2,000자 + …', `${a(ATTR_VALUE_CHARS)}${EMOJI}`, `${a(ATTR_VALUE_CHARS)}…`],
  ['대조: 짝으로 끝나는 꼭 2,000 자리 글 — 자르지 않음', `${a(ATTR_VALUE_CHARS - 2)}${EMOJI}`, `${a(ATTR_VALUE_CHARS - 2)}${EMOJI}`],
  ['대조: 한글(한 자리 글자) 2,001자 — 2,000자 + …', '가'.repeat(ATTR_VALUE_CHARS + 1), `${'가'.repeat(ATTR_VALUE_CHARS)}…`],
];

describe('속성 값 화면 글: 2,000자 자름이 서로게이트 짝을 가르지 않음', () => {
  it.each(CASES)('%s', (_name, value, want) => {
    const shown = attributeText(value);
    expect(LONE.test(shown), '짝 없는 서로게이트').toBe(false);
    expect(shown).toBe(want);
  });

  it('해석 워커가 떼어 낸 긴 값(앞부분 2,001자)도 짝을 가르지 않음', () => {
    const value = `${a(ATTR_VALUE_CHARS - 1)}${EMOJI}${a(ATTR_LONG_CHARS + 10)}`;
    const attrs: SkpAttrDictsMeta[] = [{ R: { conf: value } }];
    expect(splitLongAttrs(attrs)).not.toBeNull();
    const shown = attributeText(attrs[0]!.R!.conf);
    expect(LONE.test(shown), '짝 없는 서로게이트').toBe(false);
    expect(shown).toBe(`${a(ATTR_VALUE_CHARS - 1)}…`);
  });

  it('선택 탭 속성 칸의 줄 글·도움말에도 짝 없는 서로게이트가 없음', () => {
    const attrs: SkpAttrDictsMeta[] = [{ V: { conf: CASES[0]![1], plain: CASES[3]![1] } }];
    const doc = { scene: { meta: { attributes: attrs } } } as unknown as SkpDoc;
    const el = attrSection(doc, { title: '', rows: [], dicts: attributeDicts(attrs[0]), moreDicts: [] });
    document.body.append(el);
    const cells = [...el.querySelectorAll<HTMLElement>('.prop-row .v [translate="no"]')];
    expect(cells).toHaveLength(2);
    for (const c of cells) {
      expect(LONE.test(c.textContent ?? ''), `줄 글 ${c.textContent?.length}`).toBe(false);
      expect(LONE.test(c.getAttribute('title') ?? ''), '도움말').toBe(false);
    }
  });
});
